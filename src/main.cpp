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
volatile sig_atomic_t interrupted = 0;
void stop(int) { interrupted = 1; }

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
  }
};
const char *names[] = {"baseline", "chaos", "recovery"};
int secondsFor(const Config &c, int i) {
  return c.duration / 3 + (i == 1 ? c.duration % 3 : 0);
}
int live(Config c, std::string dev, std::string ip, std::string report,
         std::string id) {
  if (dev.empty() || dev.size() > 15 ||
      dev.find_first_not_of(
          "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-") !=
          std::string::npos)
    throw std::invalid_argument("device");
  in_addr addr{};
  if (inet_pton(AF_INET, ip.c_str(), &addr) != 1)
    throw std::invalid_argument("IPv4 required");
  if (c.direction != "both" || c.download_loss_p >= 0 ||
      c.download_latency_ms >= 0 || c.download_bandwidth_mbps >= 0 ||
      c.duplicate_p || c.corrupt_p || c.reorder_p || c.per_flow || c.port ||
      !c.address.empty() || c.end_latency_ms >= 0 ||
      c.end_bandwidth_mbps >= 0 || c.delay_model == "uniform" ||
      c.delay_model == "exponential")
    throw std::invalid_argument("simulation-only option");
  if (unshare(CLONE_NEWNET))
    throw std::runtime_error("cannot create private lab namespace");
  TunInterface tun;
  if (!tun.open(dev) || !tun.configure(ip))
    throw std::runtime_error("TUN setup failed");
  std::cerr << "Lab PID " << getpid() << " interface " << dev << std::endl;
  J result = {{"mode", "live"}, {"id", id}, {"rtt_ms", nullptr}};
  bool failed = false;
  if (c.partition)
    c.loss_p = 100;
  for (int i = 0; i < 3 && !interrupted && !failed; ++i) {
    MetricsCollector m;
    ChaosEngine engine(tun, lossModel(c), delayModel(c), m,
                       {c.filter, c.bandwidth_mbps});
    engine.setChaosEnabled(i == 1);
    auto start = SystemMonitor::sample();
    engine.start();
    std::cerr << names[i] << std::endl;
    while (!interrupted && !engine.failed &&
           steady_clock::now() < start.at + seconds(secondsFor(c, i)))
      std::this_thread::sleep_for(milliseconds(20));
    engine.stop();
    auto end = SystemMonitor::sample();
    auto sys = SystemMonitor::between(start, end);
    auto s = m.snapshot();
    auto discarded = s.matched_in - s.matched_out - s.dropped_total();
    failed = engine.failed || discarded ||
             s.packets_in != s.packets_out + s.dropped_total();
    result[names[i]] = {
        {"matched", s.matched_in},
        {"forwarded", s.matched_out},
        {"discarded", discarded},
        {"model_drops", s.dropped_loss},
        {"queue_drops", s.dropped_shaper},
        {"loss_pct", s.matched_in
                         ? 100. * (discarded + s.dropped_total()) / s.matched_in
                         : 0},
        {"processing_ms", s.latency.mean_us / 1000},
        {"min_ms", s.latency.min_us / 1000.},
        {"max_ms", s.latency.max_us / 1000.},
        {"jitter_ms", s.latency.stddev_us / 1000},
        {"throughput_mbps", s.matched_bytes_out * 8e-6 /
                                duration<double>(end.at - start.at).count()},
        {"cpu_pct", sys.cpu_percent},
        {"rss_mb", sys.memory_mb},
        {"threads", sys.threads}};
  }
  tun.close();
  bool restored = if_nametoindex(dev.c_str()) == 0 && errno == ENODEV;
  result["network_restored"] = restored;
  result["status"] = failed || !restored ? "failed"
                     : interrupted       ? "stopped"
                                         : "completed";
  std::cout << result.dump(2) << std::endl;
  ReportGenerator::writeToFile(result.dump(2), report);
  return result["status"] == "completed" ? 0 : 1;
}
int main(int argc, char **argv) try {
  std::signal(SIGINT, stop);
  std::signal(SIGTERM, stop);
  J data = J::object(), over = J::object();
  std::string dev = "tun0", ip = "10.8.0.1", report = "chaos_report.txt",
              id = "EXP-001";
  bool lab = false, check = false, pace = false;
  for (int i = 1; i < argc; ++i) {
    std::string k = argv[i];
    if (k == "--help") {
      std::cout << "NetChaos [--simulate | --lab] [--config FILE|-] "
                   "[--duration SEC] [--loss-p PCT] [--paced] [--validate]\n";
      return 0;
    }
    if (k == "--lab") {
      lab = true;
      continue;
    }
    if (k == "--simulate")
      continue;
    if (k == "--validate") {
      check = true;
      continue;
    }
    if (k == "--paced") {
      pace = true;
      continue;
    }
    if (k.substr(0, 2) != "--" || ++i >= argc)
      throw std::invalid_argument(k);
    std::string v = argv[i];
    if (k == "--config") {
      std::ifstream file;
      if (v != "-")
        file.open(v);
      std::istream &in = v == "-" ? std::cin : file;
      std::string buf(65537, ' ');
      in.read(buf.data(), buf.size());
      buf.resize(in.gcount());
      if (buf.size() > 65536 || buf.find(char(0)) != std::string::npos)
        throw std::invalid_argument("invalid config size/data");
      data = J::parse(buf);
    } else if (k == "--dev")
      dev = v;
    else if (k == "--ip")
      ip = v;
    else if (k == "--report")
      report = v;
    else if (k == "--id")
      id = v;
    else {
      k.erase(0, 2);
      std::replace(k.begin(), k.end(), '-', '_');
      over[k] = (k == "loss_model" || k == "delay_model" || k == "protocol" ||
                 k == "direction" || k == "address")
                    ? J(v)
                    : J::parse(v);
    }
  }
  data.update(over);
  Config c;
  c.load(data);
  if (check)
    return 0;
  if (lab)
    return live(c, dev, ip, report, id);
  (void)pace;
  return 2;
} catch (const std::exception &e) {
  std::cerr << e.what() << std::endl;
  return 2;
}
