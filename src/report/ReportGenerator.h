#pragma once
#include <string>
namespace chaos {
class ReportGenerator {
public:
  static void writeToFile(const std::string &text, const std::string &path);
};
} // namespace chaos
