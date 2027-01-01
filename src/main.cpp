#include "engine/Config.h"
volatile sig_atomic_t interrupted = 0;
void stop(int) { interrupted = 1; }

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
  return simulate(c,pace,interrupted);
} catch (const std::exception &e) {
  std::cerr << e.what() << std::endl;
  return 2;
}
