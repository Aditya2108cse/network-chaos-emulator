# NetChaos
Engine maintainers own src, config and CMake. Backend maintainers own backend, tests and the wire contract. Antigravity owns future frontend files. Update docs/API.md with contract changes.
Use C++17 and rootless deterministic tests. Run CTest and pytest before pushing feature/core-backend to review against develop. Never expose live controls via HTTP. Use only disposable network namespaces for authorized lab tests. Record skipped checks and measured results separately.
