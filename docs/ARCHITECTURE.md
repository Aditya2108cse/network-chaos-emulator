# NetChaos architecture
Keep IPacketIO and the original C++ models behind two execution modes. Live traffic uses a capture thread and a deadline scheduler. Simulation uses virtual time. Only simulation is available to the local FastAPI service. SQLite persists snapshots.
