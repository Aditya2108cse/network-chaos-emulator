#include "ReportGenerator.h"
#include <fstream>
void chaos::ReportGenerator::writeToFile(const std::string &text,
                                         const std::string &path) {
  std::ofstream file;
  file.exceptions(std::ios::failbit | std::ios::badbit);
  file.open(path);
  file << text << '\n';
  file.close();
}
