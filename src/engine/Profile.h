#pragma once
#include "../chaos/DelayJitterModel.h"
#include "../chaos/LossModel.h"
#include "../chaos/TokenBucket.h"
#include <algorithm>
#include <cmath>
#include <map>
#include <memory>
#include <string>

namespace chaos {
struct Profile {
  unsigned seed = 42;
  double loss_p = 5, latency_ms = 100, jitter_ms = 20, bandwidth_mbps = 0,
         duplicate_p = 0, corrupt_p = 0, reorder_p = 0;
  double end_latency_ms = -1, end_bandwidth_mbps = -1;
  bool partition = false, per_flow = false;
  std::string loss_model = "bernoulli", delay_model = "gaussian";
};
inline auto lossModel(const Profile &p) -> std::unique_ptr<ILossModel> {
  double r = p.loss_p / 100;
  if (p.loss_model == "bernoulli")
    return std::make_unique<BernoulliLossModel>(r, p.seed);
  return std::make_unique<GilbertElliottLossModel>(
      GilbertElliottLossModel::Params{.32 * r, .32 * (1 - r), 0, 1}, p.seed);
}
inline auto delayModel(const Profile &p) -> std::unique_ptr<IDelayModel> {
  if (p.delay_model == "correlated")
    return std::make_unique<CorrelatedJitterModel>(
        p.latency_ms * 1000, p.jitter_ms * 1000, .85, p.seed + 1);
  return std::make_unique<GaussianJitterModel>(p.latency_ms * 1000,
                                               p.jitter_ms * 1000, p.seed + 1);
}
} // namespace chaos
