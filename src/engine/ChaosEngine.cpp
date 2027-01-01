#include "ChaosEngine.h"
#include <algorithm>
#include <arpa/inet.h>
#include <cstring>

namespace chaos {

ChaosEngine::ChaosEngine(IPacketIO &io, MetricsCollector &metrics,
                         Options options)
    : io_(io), up_(options.upload), down_(options.download), metrics_(metrics),
      options_(options) {}
ChaosEngine::~ChaosEngine() { stop(); }

void ChaosEngine::start() {
  if (started_.exchange(true))
    return;
  capturing_.store(true, std::memory_order_relaxed);
  capture_thread_ = std::thread([this] {
    try {
      captureLoop();
    } catch (...) {
      failed = true;
    }
  });
  scheduler_thread_ = std::thread([this] {
    try {
      schedulerLoop();
    } catch (...) {
      failed = true;
    }
  });
}

void ChaosEngine::stop() {
  if (!started_.exchange(false))
    return;

  // 1. Stop reading new packets.
  capturing_.store(false, std::memory_order_relaxed);
  if (capture_thread_.joinable())
    capture_thread_.join();

  // 2. Drain: give packets already in flight time to be released.
  auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(5);
  while (!failed && queue_.size() > 0 &&
         std::chrono::steady_clock::now() < deadline) {
    std::this_thread::sleep_for(std::chrono::milliseconds(2));
  }

  // 3. Stop the scheduler.
  queue_.stop();
  if (scheduler_thread_.joinable())
    scheduler_thread_.join();
}

void ChaosEngine::captureLoop() {
  std::vector<uint8_t> rx(65536); // one reusable receive buffer

  using namespace std::chrono;
  auto start = steady_clock::now();
  in_addr local{};
  inet_pton(AF_INET, options_.local.c_str(), &local);
  uint64_t sequence = 0;
  while (!failed && capturing_.load(std::memory_order_relaxed)) {
    // poll() with a timeout so we notice shutdown promptly.
    if (!io_.waitReadable(100))
      continue;

    ssize_t n = io_.readPacket(rx.data(), rx.size());
    if (n < 0 && (errno == EAGAIN || errno == EINTR))
      continue;
    if (n <= 0) {
      failed = true;
      break;
    }

    auto now = std::chrono::steady_clock::now();
    bool matched = PacketParser::matchesProtocol(options_.protocol, rx.data(),
                                                 static_cast<size_t>(n));
    auto token = io_.token();
    bool v6 = (rx[0] >> 4) == 6;
    size_t h = v6 ? 40 : PacketParser::ipHeaderLength(rx.data(), n);
    size_t width = v6 ? 16 : 4;
    auto src = rx.data() + (v6 ? 8 : 12), dst = src + width;
    bool download = matched && (v6 ? memcmp(src, dst, width) > 0
                                   : memcmp(dst, &local, 4) == 0);
    auto &link = download ? down_ : up_;
    if (options_.direction != "both" &&
        options_.direction != (download ? "download" : "upload"))
      matched = false;
    if (matched && !options_.address.empty()) {
      unsigned char addr[16];
      matched = inet_pton(v6 ? AF_INET6 : AF_INET, options_.address.c_str(),
                          addr) == 1 &&
                (!memcmp(src, addr, width) || !memcmp(dst, addr, width));
    }
    uint8_t proto = rx[v6 ? 6 : 9];
    bool complete = matched && (v6 || (!(rx[6] & 63) && !rx[7]));
    bool transport = complete && (proto == 6 || proto == 17) &&
                     size_t(n) >= h + (proto == 6 ? 20 : 8);
    size_t header = transport && proto == 6 ? 4 * (rx[h + 12] >> 4) : 8;
    if (transport &&
        (header < (proto == 6 ? 20u : 8u) || h + header > size_t(n) ||
         (proto == 17 && size_t(rx[h + 4] * 256 + rx[h + 5]) != size_t(n) - h)))
      transport = false;
    if (options_.port)
      matched = matched && transport &&
                (rx[h] * 256 + rx[h + 1] == options_.port ||
                 rx[h + 2] * 256 + rx[h + 3] == options_.port);
    metrics_.recordIn(n, matched);
    bool active = matched && chaos_enabled_.load();
    auto drop = [&]() {
      if (!io_.drop(token))
        failed = true;
    };
    if (active && (link.p.partition || link.loss->shouldDrop())) {
      metrics_.recordLossDrop();
      drop();
      continue;
    }
    std::string flow;
    if (active && link.p.per_flow) {
      flow.assign(reinterpret_cast<char *>(src), 2 * width);
      flow.push_back(proto);
      if (transport)
        flow.append(reinterpret_cast<char *>(rx.data() + h), 4);
    }
    double fraction =
        std::min(1., duration<double>(now - start).count() / options_.seconds);
    int count = active && link.chance(link.p.duplicate_p) ? 2 : 1;
    ++sequence;
    for (int i = 0; i < count; ++i) {
      Packet pkt;
      pkt.captured_at = pkt.release_at = now;
      pkt.matched = matched;
      pkt.copy = i;
      pkt.token = token;
      bool accepted =
          !active || link.shape(flow, n, now, pkt.release_at, fraction);
      if (accepted) {
        pkt.data.assign(rx.begin(), rx.begin() + n);
        if (active) {
          pkt.release_at += microseconds(link.latency(fraction));
          if (sequence % 2 && link.chance(link.p.reorder_p))
            pkt.release_at += milliseconds(25);
          if (transport && size_t(n) > h + header &&
              link.chance(link.p.corrupt_p)) {
            pkt.data.back() ^= 1;
            metrics_.recordCorrupted();
          }
        }
        accepted = queue_.push(std::move(pkt));
      }
      if (!accepted) {
        if (!i) {
          if (matched)
            metrics_.recordShaperDrop();
          drop();
        }
        break;
      }
      duplicates += i;
    }
  }
}
void ChaosEngine::schedulerLoop() {
  // Only correlate complete ICMPv4 requests and replies observed in this phase.
  std::map<std::string, std::chrono::steady_clock::time_point> pending;
  for (;;) {
    auto maybe_pkt = queue_.pop();
    if (!maybe_pkt.has_value())
      break; // queue stopped

    Packet &pkt = *maybe_pkt;

    ssize_t written =
        io_.release(pkt.token, pkt.data.data(), pkt.size()) ? pkt.size() : 0;
    if (written != static_cast<ssize_t>(pkt.size())) {
      failed = true;
      break;
    }
    if (written > 0) {
      copies_out += pkt.copy;
      auto *data = pkt.data.data();
      auto h = PacketParser::ipHeaderLength(data, pkt.size());
      if (pkt.matched && !pkt.copy && h && data[9] == 1 && !(data[6] & 63) &&
          !data[7] && pkt.size() >= h + 8 && !data[h + 1] &&
          (data[h] == 8 || data[h] == 0) &&
          PacketParser::onesComplementChecksum(data + h, pkt.size() - h) == 0) {
        bool request = data[h] == 8;
        std::string key(reinterpret_cast<char *>(data + (request ? 12 : 16)),
                        4);
        key.append(reinterpret_cast<char *>(data + (request ? 16 : 12)), 4);
        key.append(reinterpret_cast<char *>(data + h + 4), 4);
        if (request) {
          if (pending.size() >= 4096)
            pending.erase(pending.begin());
          pending[key] = pkt.captured_at;
        } else if (auto it = pending.find(key); it != pending.end()) {
          echo_total_ms += std::chrono::duration<double, std::milli>(
                               std::chrono::steady_clock::now() - it->second)
                               .count();
          ++echo_count;
          pending.erase(it);
        }
      }
      metrics_.recordOut(static_cast<size_t>(written), pkt.matched);
      if (pkt.matched) {
        auto us = std::chrono::duration_cast<std::chrono::microseconds>(
                      std::chrono::steady_clock::now() - pkt.captured_at)
                      .count();
        metrics_.recordLatencyMicros(static_cast<long>(us));
      }
    }
  }
}

} // namespace chaos
