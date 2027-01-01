#pragma once
#include "engine/ChaosEngine.h"
#include "engine/Profile.h"
#include "metrics/SystemMonitor.h"
#include "net/TunInterface.h"
#include "report/ReportGenerator.h"
#include <arpa/inet.h>
#include <csignal>
#include <fstream>
#include <iostream>
#include <net/if.h>
#include <nlohmann/json.hpp>
#include <sched.h>
#include <unistd.h>
using namespace chaos;
using namespace std::chrono;
using J = nlohmann::json;
struct Config : Profile {
  int duration = 60, pps = 1000, port = 0;
  std::string protocol = "all", direction = "both", address = "";
  double download_loss_p = -1, download_latency_ms = -1,
         download_bandwidth_mbps = -1;
  ProtocolFilter filter{};
  void load(J data) {
    if (!data.is_object())
      throw std::invalid_argument("object required");
    auto field = [&](const char *key, auto &v, double lo, double hi) {
      if (!data.contains(key))
        return;
      auto x = data.at(key);
      using T = std::decay_t<decltype(v)>;
      if constexpr (std::is_same_v<T, bool>) {
        if (!x.is_boolean())
          throw std::invalid_argument(key);
      } else if constexpr (std::is_arithmetic_v<T>) {
        if (!x.is_number() ||
            (std::is_integral_v<T> && !x.is_number_integer()) ||
            x.get<double>() < lo || x.get<double>() > hi)
          throw std::invalid_argument(key);
      }
      v = x.get<T>();
      data.erase(key);
    };
#define READ(k, a, b) field(#k, k, a, b)
    READ(duration, 3, 3600);
    READ(pps, 1, 100000);
    READ(seed, 0, 4294967295.);
    READ(port, 0, 65535);
    READ(protocol, 0, 0);
    READ(address, 0, 0);
    READ(direction, 0, 0);
    READ(loss_model, 0, 0);
    READ(delay_model, 0, 0);
    READ(loss_p, 0, 100);
    READ(latency_ms, 0, 3000);
    READ(jitter_ms, 0, 1000);
    READ(bandwidth_mbps, 0, 100000);
    READ(duplicate_p, 0, 100);
    READ(corrupt_p, 0, 100);
    READ(reorder_p, 0, 100);
    READ(partition, 0, 0);
    READ(per_flow, 0, 0);
    READ(download_loss_p, -1, 100);
    READ(download_latency_ms, -1, 3000);
    READ(download_bandwidth_mbps, -1, 100000);
    READ(end_latency_ms, -1, 3000);
    READ(end_bandwidth_mbps, -1, 100000);
#undef READ
    for (double v :
         {download_loss_p, download_latency_ms, download_bandwidth_mbps,
          end_latency_ms, end_bandwidth_mbps})
      if (v < 0 && v != -1)
        throw std::invalid_argument("invalid override");
    unsigned char buf[16];
    if (!data.empty() || !parseProtocolFilter(protocol, filter) ||
        (direction != "both" && direction != "upload" &&
         direction != "download") ||
        (loss_model != "bernoulli" && loss_model != "gilbert-elliott") ||
        (delay_model != "gaussian" && delay_model != "correlated" &&
         delay_model != "uniform" && delay_model != "exponential") ||
        (!address.empty() &&
         (address.find(char(0)) != std::string::npos ||
          (inet_pton(AF_INET, address.c_str(), buf) != 1 &&
           inet_pton(AF_INET6, address.c_str(), buf) != 1))))
      throw std::invalid_argument("unknown field or invalid selection");
    if (!address.empty()) {
      char canonical[INET6_ADDRSTRLEN];
      if (!inet_ntop(address.find(':') == std::string::npos ? AF_INET
                                                            : AF_INET6,
                     buf, canonical, sizeof canonical))
        throw std::invalid_argument("bad address");
      address = canonical;
    }
  }
};
inline const char *names[] = {"baseline", "chaos", "recovery"};
inline int secondsFor(const Config &c, int i) {
  return c.duration / 3 + (i == 1 ? c.duration % 3 : 0);
}
int simulate(const Config &, bool, volatile sig_atomic_t &);
inline Profile download(const Config &c) {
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
