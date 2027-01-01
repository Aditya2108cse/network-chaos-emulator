cmake_minimum_required(VERSION 3.16)
project(chaos_emulator CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

add_compile_options(-Wall -Wextra)

add_library(core
    src/net/TunInterface.cpp
    src/net/PacketParser.cpp
    src/chaos/LossModel.cpp
    src/chaos/DelayJitterModel.cpp
    src/chaos/TokenBucket.cpp
    src/scheduler/DelayQueue.cpp
    src/metrics/MetricsCollector.cpp
    src/metrics/SystemMonitor.cpp
    src/engine/ChaosEngine.cpp
    src/report/ReportGenerator.cpp
)

target_include_directories(core PUBLIC src)
target_link_libraries(core PUBLIC pthread)
file(GLOB PY_HEADERS "${CMAKE_SOURCE_DIR}/.venv/lib/python*/site-packages/nlohmann_json/include")
find_path(JSON_INCLUDE nlohmann/json.hpp HINTS ${PY_HEADERS} REQUIRED)
add_executable(chaos_emulator src/main.cpp src/engine/Simulation.cpp)
target_include_directories(chaos_emulator PRIVATE ${JSON_INCLUDE})
target_link_libraries(chaos_emulator PRIVATE core)
enable_testing()
add_executable(test_models src/tests/test_models.cpp)
target_link_libraries(test_models PRIVATE core)
add_test(NAME models COMMAND test_models)
add_test(NAME config COMMAND chaos_emulator --validate --config ${CMAKE_SOURCE_DIR}/config/profile.json)
add_test(NAME invalid COMMAND chaos_emulator --validate --loss-p 101)
set_tests_properties(invalid PROPERTIES WILL_FAIL TRUE)
add_executable(test_engine src/tests/test_engine.cpp)
target_compile_options(test_engine PRIVATE -UNDEBUG)
target_link_libraries(test_engine PRIVATE core)
add_test(NAME engine COMMAND test_engine)
add_test(NAME simulation COMMAND python3 ${CMAKE_SOURCE_DIR}/tests/simulation.py $<TARGET_FILE:chaos_emulator>)
option(NETCHAOS_NFQUEUE "Enable isolated NFQUEUE verdicts" OFF)
if(NETCHAOS_NFQUEUE)
  find_path(NFQ_HEADERS libnetfilter_queue/libnetfilter_queue.h REQUIRED)
  find_library(NFQ_LIB netfilter_queue REQUIRED)
  target_sources(chaos_emulator PRIVATE src/net/NfQueue.cpp)
  target_include_directories(chaos_emulator PRIVATE ${NFQ_HEADERS})
  target_link_libraries(chaos_emulator PRIVATE ${NFQ_LIB})
  target_compile_definitions(chaos_emulator PRIVATE NETCHAOS_NFQUEUE)
endif()
