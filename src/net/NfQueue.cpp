#include "NfQueue.h"
#include <arpa/inet.h>
#include <cstring>
#include <libnetfilter_queue/libnetfilter_queue.h>
#include <linux/netfilter.h>
#include <mutex>
#include <poll.h>
#include <stdexcept>
namespace chaos {
namespace {
class Queue final : public IPacketIO {
  std::unique_ptr<nfq_handle, decltype(&nfq_close)> handle{nfq_open(),
                                                           nfq_close};
  std::unique_ptr<nfq_q_handle, decltype(&nfq_destroy_queue)> queue{
      nullptr, nfq_destroy_queue};
  std::mutex lock;
  char buffer[131072];
  uint8_t *dest = nullptr;
  size_t cap = 0;
  int length = 0;
  uint32_t id = 0;
  static int receive(nfq_q_handle *, nfgenmsg *, nfq_data *data, void *ctx) {
    auto &self = *static_cast<Queue *>(ctx);
    auto h = nfq_get_msg_packet_hdr(data);
    unsigned char *payload = nullptr;
    int bytes = nfq_get_payload(data, &payload);
    if (!h || bytes <= 0 || size_t(bytes) > self.cap || self.length)
      return -1;
    self.id = ntohl(h->packet_id);
    memcpy(self.dest, payload, bytes);
    self.length = bytes;
    return 0;
  }

public:
  Queue() {
    if (!handle)
      throw std::runtime_error("nfq_open failed");
    queue.reset(nfq_create_queue(handle.get(), 0, receive, this));
    if (!queue || nfq_set_mode(queue.get(), NFQNL_COPY_PACKET, 65535) < 0 ||
        nfq_set_queue_maxlen(queue.get(), 4096) < 0)
      throw std::runtime_error("NFQUEUE 0 unavailable");
  }
  bool waitReadable(int timeout) override {
    pollfd p{nfq_fd(handle.get()), POLLIN, 0};
    int n = poll(&p, 1, timeout);
    if ((n < 0 && errno != EINTR) ||
        (p.revents & (POLLERR | POLLHUP | POLLNVAL)))
      throw std::runtime_error("queue poll failed");
    return n > 0;
  }
  ssize_t readPacket(uint8_t *b, size_t size) override {
    auto n = recv(nfq_fd(handle.get()), buffer, sizeof buffer, MSG_DONTWAIT);
    if (n <= 0)
      return n;
    std::lock_guard<std::mutex> guard(lock);
    dest = b;
    cap = size;
    length = 0;
    if (nfq_handle_packet(handle.get(), buffer, n) < 0 || !length) {
      errno = EIO;
      return -1;
    }
    return length;
  }
  uint32_t token() const override { return id; }
  bool drop(uint32_t key) override {
    std::lock_guard<std::mutex> guard(lock);
    return nfq_set_verdict(queue.get(), key, NF_DROP, 0, nullptr) >= 0;
  }
  bool release(uint32_t key, const uint8_t *, size_t) override {
    std::lock_guard<std::mutex> guard(lock);
    return nfq_set_verdict(queue.get(), key, NF_ACCEPT, 0, nullptr) >= 0;
  }
  ssize_t writePacket(const uint8_t *, size_t) override { return -1; }
};
} // namespace
std::unique_ptr<IPacketIO> openQueue() { return std::make_unique<Queue>(); }
} // namespace chaos
