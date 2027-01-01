#include "engine/ChaosEngine.h"
#include "engine/Profile.h"
#include <cassert>
#include <cstring>
using namespace chaos;
using namespace std::chrono;
struct Fake : IPacketIO {
  bool ready = true;
  bool fail = false;
  bool waitReadable(int) override {
    if (!ready)
      std::this_thread::sleep_for(milliseconds(1));
    return ready;
  }
  ssize_t readPacket(uint8_t *b, size_t) override {
    ready = false;
    memset(b, 0, 28);
    b[0] = 69;
    b[3] = 28;
    b[9] = 17;
    b[25] = 8;
    PacketParser::fixIpChecksum(b, 28);
    return 28;
  }
  ssize_t writePacket(const uint8_t *, size_t n) override {
    return fail ? 0 : n;
  }
};
int main() {
  Fake io;
  uint8_t b[28];
  io.readPacket(b, 28);
  assert(!PacketParser::ipHeaderLength(b, 27));
  b[7] = 1;
  PacketParser::fixIpChecksum(b, 28);
  assert(!PacketParser::parseFlowKey(b, 28));
  b[6] = 64;
  assert(!PacketParser::ipHeaderLength(b, 28));
  uint8_t v6[48] = {};
  v6[0] = 0x60;
  v6[5] = 8;
  v6[6] = 17;
  assert(PacketParser::matchesProtocol(ProtocolFilter::Udp, v6, 48));
  assert(!PacketParser::matchesProtocol(ProtocolFilter::Udp, v6, 47));
  DelayQueue q(1, 3);
  Packet p;
  p.data.resize(4);
  assert(!q.push(p));
  p.data.resize(2);
  assert(q.push(p));
  assert(!q.push(p));
  q.stop();
  assert(!q.pop());
  TokenBucket bucket(1000, 1000);
  TokenBucket::Clock::time_point t{}, out;
  assert(bucket.tryReserve(1000, t, seconds(0), out));
  assert(!bucket.tryReserve(100, t, milliseconds(99), out));
  assert(bucket.tryReserve(100, t, milliseconds(100), out) &&
         out - t == milliseconds(100));
  Profile c;
  c.loss_model = "gilbert-elliott";
  c.loss_p = 35;
  auto model = lossModel(c);
  int count = 0;
  for (int i = 0; i < 200000; i++)
    count += model->shouldDrop();
  assert(std::abs(count - 70000) < 2500);
  c.loss_p = 0;
  c.latency_ms = 25;
  c.jitter_ms = 0;
  for (bool bad : {false, true}) {
    io.ready = true;
    io.fail = bad;
    MetricsCollector m;
    ChaosEngine e(io, m, {ProtocolFilter::All, c, c});
    e.start();
    for (int i = 0; i < 500 && !m.snapshot().matched_in; i++)
      std::this_thread::sleep_for(milliseconds(1));
    e.stop();
    auto s = m.snapshot();
    assert(e.failed == bad && s.matched_in == 1 && s.matched_out == !bad);
    if (!bad)
      assert(s.latency.mean_us >= 25000);
  }

  c.duplicate_p = 100;
  io.fail = false;
  io.ready = true;
  MetricsCollector m;
  ChaosEngine e(io, m, {ProtocolFilter::Udp, c, c});
  e.start();
  for (int i = 0; i < 500 && !m.snapshot().matched_in; i++)
    std::this_thread::sleep_for(milliseconds(1));
  e.stop();
  assert(e.duplicates == 1 && e.copies_out == 1 &&
         m.snapshot().matched_out == 2);
}
