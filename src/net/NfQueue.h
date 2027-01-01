#pragma once
#include "PacketIO.h"
#include <memory>
namespace chaos {
// Caller must first create an isolated network namespace.
std::unique_ptr<IPacketIO> openQueue();
} // namespace chaos
