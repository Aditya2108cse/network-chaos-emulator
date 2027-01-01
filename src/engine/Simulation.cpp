#include "Config.h"
#include <queue>
namespace {
using Time = long long; // virtual microseconds
constexpr int bytes = 1200;
struct Event {
  Time due, start, origin;
  int flow;
  bool down, copy;
  uint8_t payload;
  bool operator<(const Event &b) const {
    return std::tie(due, origin, down, copy) >
           std::tie(b.due, b.origin, b.down, b.copy);
  }
};
struct Link {
  Profile p;
  std::mt19937 rng;
  std::unique_ptr<ILossModel> loss;
  std::unique_ptr<IDelayModel> delay;
  std::map<int, TokenBucket> buckets;
  explicit Link(Profile profile)
      : p(profile), rng(p.seed + 2), loss(lossModel(p)) {
    // Use a positive offset so the jitter sample is signed even during ramps.
    profile.latency_ms = 30000;
    delay = delayModel(profile);
  }
  bool chance(double pct) {
    return std::uniform_real_distribution<>(0, 100)(rng) < pct;
  }
  Time latency(double fraction) {
    double base = p.latency_ms;
    if (p.end_latency_ms >= 0)
      base += (p.end_latency_ms - base) * fraction;
    double noise;
    if (p.delay_model == "uniform")
      noise = std::uniform_real_distribution<>(-sqrt(3.), sqrt(3.))(rng) *
              p.jitter_ms;
    else if (p.delay_model == "exponential")
      noise = (std::exponential_distribution<>(1)(rng) - 1) * p.jitter_ms;
    else
      noise = delay->nextDelayMicros() / 1000. - 30000;
    return std::max<Time>(0, llround((base + noise) * 1000));
  }
  bool shape(Event &e, double fraction) {
    double mbps = p.bandwidth_mbps;
    if (p.end_bandwidth_mbps >= 0)
      mbps += (p.end_bandwidth_mbps - mbps) * fraction;
    if (mbps <= 0)
      return true;
    double rate = mbps * 125000;
    auto &bucket = buckets
                       .try_emplace(p.per_flow ? e.flow : 0, rate,
                                    std::max(3000., rate * .01))
                       .first->second;
    bucket.setRate(rate);
    auto now = TokenBucket::Clock::time_point(microseconds(e.start)), out = now;
    if (!bucket.tryReserve(bytes, now, milliseconds(300), out))
      return false;
    e.due += duration_cast<microseconds>(out - now).count();
    return true;
  }
};
Profile download(const Config &c) {
  Profile p = c;
  p.seed += 7;
  if (c.download_loss_p >= 0)
    p.loss_p = c.download_loss_p;
  if (c.download_latency_ms >= 0)
    p.latency_ms = c.download_latency_ms;
  if (c.download_bandwidth_mbps >= 0)
    p.bandwidth_mbps = c.download_bandwidth_mbps;
  return p;
}
struct Phase {
  const Config &c;
  int index;
  Time length;
  Link up, down;
  std::priority_queue<Event> queue;
  long long sent = 0, received = 0, drops = 0, overflow = 0, copies = 0,
            corrupt = 0, reordered = 0, echoes = 0, matched = 0;
  Time residence = 0, rtt = 0, last[2] = {-1, -1};
  Phase(const Config &config, int i)
      : c(config), index(i), length(secondsFor(c, i) * 1000000LL), up(c),
        down(download(c)) {}
  bool matches(const Event &e) {
    if (c.direction != "both" &&
        c.direction != (e.down ? "download" : "upload"))
      return false;
    if (c.port && c.port != 8000 + e.flow)
      return false;
    if (c.filter != ProtocolFilter::All && c.filter != ProtocolFilter::Udp)
      return false;
    if (c.address.empty())
      return true;
    return e.flow % 2
               ? (c.address == "2001:db8::1" || c.address == "2001:db8::2")
               : (c.address == "192.0.2.1" || c.address == "192.0.2.2");
  }
  void submit(Event e) {
    ++sent;
    auto &link = e.down ? down : up;
    bool match = matches(e);
    matched += match;
    bool active = index == 1 && match;
    if (active && (link.p.partition || link.loss->shouldDrop())) {
      ++drops;
      return;
    }
    int count = active && link.chance(link.p.duplicate_p) ? 2 : 1;
    for (int i = 0; i < count; ++i) {
      Event item = e;
      item.copy = i;
      double f = std::min(1., double(e.start) / length);
      if (queue.size() >= 4096 || (active && !link.shape(item, f))) {
        if (!i) {
          ++drops;
          ++overflow;
          return;
        }
        break;
      }
      copies += i;
      if (active) {
        item.due += link.latency(f);
        if (link.chance(link.p.reorder_p) &&
            ((e.origin * c.pps / 1000000) % 2 == 0))
          item.due += 2000000 / c.pps;
        if (link.chance(link.p.corrupt_p)) {
          item.payload ^= 1;
          ++corrupt;
        }
      }
      queue.push(item);
    }
  }
  void drain(Time until) {
    while (!queue.empty() && queue.top().due <= until) {
      auto e = queue.top();
      queue.pop();
      ++received;
      residence += e.due - e.start;
      if (e.copy)
        continue;
      auto &prev = last[e.down];
      reordered += e.origin < prev;
      prev = std::max(prev, e.origin);
      if (e.payload != 42)
        continue;
      if (e.down) {
        ++echoes;
        rtt += e.due - e.origin;
      } else
        submit({e.due, e.due, e.origin, e.flow, true, false, 42});
    }
  }
  J metrics(double seconds) {
    return {{"sent", sent},
            {"matched", matched},
            {"received", received},
            {"dropped", drops},
            {"overflow", overflow},
            {"duplicates", copies},
            {"corrupted", corrupt},
            {"reordered", reordered},
            {"in_flight", queue.size()},
            {"loss_pct", sent ? drops * 100. / sent : 0},
            {"processing_ms", received ? residence * .001 / received : 0},
            {"rtt_ms", echoes ? J(rtt * .001 / echoes) : J(nullptr)},
            {"echoes", echoes},
            {"throughput_mbps", received * bytes * 8e-6 / seconds}};
  }
};
} // namespace
int simulate(const Config &c, bool paced, volatile sig_atomic_t &interrupted) {
  J result = {{"mode", "simulation"}, {"status", "running"}, {"seed", c.seed}};
  for (int i = 0; i < 3 && !interrupted; ++i) {
    Phase p(c, i);
    Time seq = 0;
    result["phase"] = names[i];
    for (int tick = 1; tick <= secondsFor(c, i) * 10 && !interrupted; ++tick) {
      Time end = tick * 100000LL;
      while (seq * 1000000 / c.pps < end) {
        Time now = seq * 1000000 / c.pps;
        p.drain(now);
        p.submit({now, now, now, int(seq % 4), false, false, 42});
        ++seq;
      }
      p.drain(end == p.length ? INT64_MAX : end);
      if (paced || end == p.length) {
        result[names[i]] = p.metrics(tick * .1);
        if (paced) {
          std::cout << result.dump() << std::endl;
          std::this_thread::sleep_for(milliseconds(100));
        }
      }
    }
  }
  result["status"] = interrupted ? "stopped" : "completed";
  std::cout << result.dump() << std::endl;
  return interrupted ? 130 : 0;
}
