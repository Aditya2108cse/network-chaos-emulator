#include "TunInterface.h"

#include <arpa/inet.h>
#include <cstdio>
#include <cstring>
#include <stdexcept>

#include <cerrno>
#include <fcntl.h>
#include <linux/if.h>
#include <linux/if_tun.h>
#include <poll.h>
#include <sys/ioctl.h>
#include <unistd.h>

namespace chaos {

TunInterface::~TunInterface() { close(); }

TunInterface::TunInterface(TunInterface &&other) noexcept
    : fd_(other.fd_), dev_name_(std::move(other.dev_name_)) {
  other.fd_ = -1;
}

TunInterface &TunInterface::operator=(TunInterface &&other) noexcept {
  if (this != &other) {
    close();
    fd_ = other.fd_;
    dev_name_ = std::move(other.dev_name_);
    other.fd_ = -1;
  }
  return *this;
}

bool TunInterface::open(const std::string &dev_name) {
  // /dev/net/tun is the clone device: every TUN/TAP interface is created
  // by opening this same node and then telling the kernel, via ioctl(),
  // which interface name and mode (TUN = L3/IP packets, no Ethernet
  // header, vs TAP = L2 frames) we want.
  fd_ = ::open("/dev/net/tun", O_RDWR | O_NONBLOCK | O_CLOEXEC);
  if (fd_ < 0) {
    std::perror("open(/dev/net/tun)");
    return false;
  }

  struct ifreq ifr;
  std::memset(&ifr, 0, sizeof(ifr));
  // IFF_TUN: we want raw IP packets, not Ethernet frames.
  // IFF_NO_PI: don't prefix each packet with the 4-byte protocol info
  // header the kernel would otherwise add -- keeps our parsing simple
  // since we only handle IPv4/IPv6 payloads directly.
  ifr.ifr_flags = IFF_TUN | IFF_TUN_EXCL | IFF_NO_PI;
  std::strncpy(ifr.ifr_name, dev_name.c_str(), IFNAMSIZ - 1);

  if (ioctl(fd_, TUNSETIFF, &ifr) < 0) {
    std::perror("ioctl(TUNSETIFF)");
    ::close(fd_);
    fd_ = -1;
    return false;
  }

  dev_name_ = ifr.ifr_name; // kernel may adjust/confirm the actual name
  return true;
}

bool TunInterface::configure(const std::string &local_ip) {
  if (fd_ < 0)
    return false;

  ifreq req{};
  std::memcpy(req.ifr_name, dev_name_.c_str(), dev_name_.size() + 1);
  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  if (inet_pton(AF_INET, local_ip.c_str(), &addr.sin_addr) != 1)
    return false;
  int sock = socket(AF_INET, SOCK_DGRAM | SOCK_CLOEXEC, 0);
  if (sock < 0)
    return false;
  memcpy(&req.ifr_addr, &addr, sizeof addr);
  bool ok = ioctl(sock, SIOCSIFADDR, &req) == 0;
  addr.sin_addr.s_addr = htonl(0xffffff00);
  memcpy(&req.ifr_netmask, &addr, sizeof addr);
  ok = ok && ioctl(sock, SIOCSIFNETMASK, &req) == 0 &&
       ioctl(sock, SIOCGIFFLAGS, &req) == 0;
  req.ifr_flags |= IFF_UP;
  ok = ok && ioctl(sock, SIOCSIFFLAGS, &req) == 0;
  ::close(sock);
  return ok;
}

bool TunInterface::waitReadable(int timeout_ms) {
  if (fd_ < 0)
    return false;
  struct pollfd pfd;
  pfd.fd = fd_;
  pfd.events = POLLIN;
  pfd.revents = 0;
  int rc = ::poll(&pfd, 1, timeout_ms);
  if ((rc < 0 && errno != EINTR) ||
      (pfd.revents & (POLLHUP | POLLERR | POLLNVAL)))
    throw std::runtime_error("TUN poll failed");
  return rc > 0 && (pfd.revents & POLLIN);
}

ssize_t TunInterface::readPacket(uint8_t *buf, size_t cap) {
  if (fd_ < 0)
    return -1;
  return ::read(fd_, buf, cap);
}

ssize_t TunInterface::writePacket(const uint8_t *buf, size_t len) {
  if (fd_ < 0)
    return -1;
  return ::write(fd_, buf, len);
}

void TunInterface::close() {
  if (fd_ >= 0) {
    ::close(fd_);
    fd_ = -1;
  }
}

} // namespace chaos
