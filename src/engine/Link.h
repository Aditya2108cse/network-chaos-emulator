#pragma once
#include "Profile.h"
namespace chaos {
template <class Key> struct Link {
  Profile p;
  std::mt19937 rng;
  std::unique_ptr<ILossModel> loss;
  std::unique_ptr<IDelayModel> delay;
  std::map<Key, TokenBucket> buckets;
  explicit Link(Profile profile)
      : p(profile), rng(p.seed + 2), loss(lossModel(p)) {
    // Use a positive offset so the jitter sample is signed even during ramps.
    profile.latency_ms = 30000;
    delay = delayModel(profile);
  }
  bool chance(double pct) {
    return std::uniform_real_distribution<>(0, 100)(rng) < pct;
  }
  long long latency(double fraction) {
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
    return std::max<long long>(0, llround((base + noise) * 1000));
  }
  bool shape(const Key &flow, size_t bytes, TokenBucket::Clock::time_point now,
             TokenBucket::Clock::time_point &out, double fraction) {
    double mbps = p.bandwidth_mbps;
    if (p.end_bandwidth_mbps >= 0)
      mbps += (p.end_bandwidth_mbps - mbps) * fraction;
    if (mbps <= 0)
      return true;
    double rate = mbps * 125000;
    Key key = p.per_flow ? flow : Key{};
    if (buckets.size() >= 4096 && !buckets.count(key))
      return false;
    auto &bucket = buckets.try_emplace(key, rate, std::max(3000., rate * .01))
                       .first->second;
    bucket.setRate(rate);
    return bucket.tryReserve(bytes, now, std::chrono::milliseconds(300), out);
  }
};
} // namespace chaos
