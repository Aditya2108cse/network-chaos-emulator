#pragma once
#include "../chaos/ImpairmentModel.h"
#include "../chaos/TokenBucket.h"
#include "../metrics/MetricsCollector.h"
#include "../net/PacketIO.h"
#include "../net/PacketParser.h"
#include "../scheduler/DelayQueue.h"

#include "Link.h"
#include <atomic>
#include <memory>
#include <optional>
#include <thread>

namespace chaos {

// Pipeline:
//
//   capture thread:  read -> classify (protocol filter)
//                         -> loss model -> bandwidth shaper -> delay model
//                         -> DelayQueue (min-heap by release time)
//   scheduler thread: pop due packet -> write back -> record latency
//
// Packets that don't match the protocol filter, or all packets while chaos
// is disabled (baseline phase), skip impairment and are forwarded at once.
class ChaosEngine {
public:
  struct Options {
    ProtocolFilter protocol = ProtocolFilter::All;
    Profile upload, download;
    double seconds = 1;
    std::string local = "10.8.0.1", address = "", direction = "both";
    int port = 0;
  };
  ChaosEngine(IPacketIO &io, MetricsCollector &metrics, Options options);
  // Final counters are read after stop() has joined both workers.
  uint64_t duplicates = 0, copies_out = 0, echo_count = 0;
  double echo_total_ms = 0;
  ~ChaosEngine();

  void start();
  std::atomic<bool> failed{false};

  // Stops capturing, lets already-queued packets finish (up to a bounded
  // wait), then stops the scheduler.
  void stop();

  // When disabled, every packet is forwarded immediately (baseline mode).
  void setChaosEnabled(bool enabled) {
    chaos_enabled_.store(enabled, std::memory_order_relaxed);
  }

private:
  void captureLoop();
  void schedulerLoop();

  IPacketIO &io_;
  Link<std::string> up_, down_;
  MetricsCollector &metrics_;
  Options options_;

  DelayQueue queue_;
  std::thread capture_thread_;
  std::thread scheduler_thread_;
  std::atomic<bool> started_{false};
  std::atomic<bool> capturing_{false};
  std::atomic<bool> chaos_enabled_{true};
};

} // namespace chaos
