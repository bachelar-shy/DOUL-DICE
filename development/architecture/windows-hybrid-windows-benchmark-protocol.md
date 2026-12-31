# ADR-006 — deciding Windows benchmark protocol (proposed, not executed)

Preconditions: approved Windows x64 test host, identical supported Windows build,
WebView2 runtime, CPU/RAM/storage and Defender policy; authorized synthetic
test account and dataset; equivalent authenticated DICE features; source commit
and installer hashes; actual A and integrated B builds. C (retired native
prototype) is not comparable where required features are missing. Do not use
Home MCP or production user data. Do not rank C based on smaller fixture scope.

## A/B test conditions and metrics

- A uses the actual maintained remote WebView2 shell and server's normal cache
  behavior. B uses real signed local resource selection (includes disk I/O,
  verification, WebView2 initialization, API negotiation and fallback). Use
  identical HTTPS service/build and transport. Preserve real caching policy and
  report it; no Playwright interception in deciding runs.
- Test proposed fixed network profiles: LAN 2 ms RTT / 100 Mbps each way,
  regional WAN 40 ms RTT / 30 Mbps down / 10 Mbps up, and constrained WAN
  120 ms RTT / 5 Mbps down / 2 Mbps up; initially 0% added loss, followed by
  a separate 1% loss resilience condition. Measure actual RTT/throughput and
  record DNS/TLS and traffic shaping details before accepting runs.
  Keep network conditions equal, alternate randomized balanced arm order,
  discard four warm-up pairs before recording, 30 measured runs per arm/condition.
  Never reuse a single warm browser process and call it cold.
- Cold-process launch: close only candidate app and its dedicated renderer
  processes, record process-tree start and authenticated usable app state.
  Distinguish OS page-cache state and per-app browser profile state. Use a
  documented fresh dedicated test profile for cold-profile runs; cold OS-cache
  runs require a controlled clean test VM snapshot or reboot of a disposable
  Windows test host, not a production workstation. Report cold-process with
  warm OS cache separately; never infer OS cache eviction. Warm launch/
  reload: record actual existing-process/profile state and real HTTP cache.
- Readiness: existing authorized session restored or identical synthetic login,
  inbox/chat list and specified 1,000-message fixture rendered, required current
  module interactions usable. Record startup p50/p95, chat switch p50/p95,
  scroll/input latency, full private working-set and CPU across candidate and
  child WebView2 processes, renderer processes, API traffic, asset bytes,
  incremental update transfer and failures. Record store Select disk/hash cost
  separately and test loose vs packed files with Defender enabled.
- 100/125/150% DPI; KR/VN/EN IME; ordinary file upload/download, meetings, calls,
  notifications, tray, shortcut, multi-window/account, reconnect, token refresh/
  logout/revocation, WebSocket/SSE; rolling-deploy and old-session invalidation.
- Failure cases: malformed/expired signatures, old key, floor/cache deletion or
  replacement, partial writes, process interruption before/after pointer
  switch, sharing violations, reparse/path races, cache quota, offline/reconnect,
  installer upgrade/reinstall/uninstall and rollback. Windows OS ACL and
  durable protected anti-rollback verification required. Use only isolated test
  account and disposable data. Do not deliberately power-cycle production host.

## Decision criteria (propose and agree before measurements)

Preserve all required functions and security, zero unresolved critical failures.
B should demonstrate a meaningful authenticated cold startup p50 improvement
(target >=20% or >=300 ms), warm p95 no more than 10% worse, process-tree private
memory no more than 15% higher, and lower relevant asset transfer. Report full raw
samples and failure counts; use nearest-rank p50/p95 and paired per-condition
median time differences, report all failures and confidence limitations
(no discarded failures, no after-the-fact threshold
tuning). If not demonstrated or security/maintainability remains worse, keep A.
Independent reviewer compares source evidence and checks the measurement method.
No actual Windows results, release approval or staff distribution claimed.
