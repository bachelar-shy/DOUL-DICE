# Windows desktop work plan — 2026-12-15
AI work batches, not human-day estimates. Proposed coordinator Boram; record actual owners and independent reviewers before execution. Preserve operating DICE and existing candidate work. No deployment, signing or merge/push authorization in this plan.

| ID / priority | Role and work | Dependency | Completion evidence |
|---|---|---|---|
| G-01 P0 | Lead: common handoff, ADR, gate, task template and active worktrees | none | Preflight passes; architecture/release correctly blocked |
| R-01 P0 | Research: prior REA, authorized Lark Windows runtime and shell/asset/update/cache boundaries | G-01 | Original version, evidence, facts/inferences/unknowns |
| B-01 P0 | QA: equal-scope Windows benchmark fixtures for A and C | G-01 | Raw data or explicit blocker; no unmatched comparisons |
| S-01 P0 | Security/architecture: A/B/C/D alternatives, local UI origin, signed asset, bridge, API/session/cache threat model | G-01 | Provisional safe contract and negative tests |
| B-02 P0 | Desktop: isolated B prototype with existing shared UI and minimal shell/asset integration | R-01 minimum handoff + S-01 safe contract | Reproducible build and comparable A/B/C evidence |
| A-01 GATE A | Independent reviewer: architecture acceptance | R-01/B-01/S-01/B-02 | Accepted ADR with comparative evidence, or retain A and record blockers |
| D-01 P1 | Shell: tray, single instance, notification/deep link, Control+Space, file/window handling, IME and meeting permissions | A-01 | Native integration tests; no duplicate business UI |
| D-02 P1 | Web/build: common UI packages, version compatibility, signed local resources/fallback if selected | A-01 | One source, all current modules, reproducible bundle |
| D-03 P1 | Release: existing NSIS/updater, signed catalog, profile continuity, staged swap and recovery | A-01 | Standard-user install/upgrade/uninstall, trust negatives and rollback |
| S-02 P1 | API/security: session revoke, reconnect, account isolation; optional cache/outbox only with approved policy | A-01 | Two-user/no duplicate/no leak/failure tests |
| Q-01 P2 | Independent QA: Windows 10/11 where supported, 100/125/150% DPI, KR/VN/EN IME, Lark paired scenarios and final benchmark | D-01..03/S-02 | Functional/parity/readiness reported separately; no unresolved release blocker |
| R-02 GATE R | Integration lead + independent QA: signing/provenance, authorized pilot and rollback | Q-01 + signing | Release gate passed, pilot authorized; no automatic staff rollout |

Parallel: R-01/B-01/S-01 after G-01; B-02 after safe minimum contract. D-01/D-02/D-03/S-02 only after accepted ADR, disjoint paths with shared contract owner. QA designs checks in parallel. One operator per real Windows GUI.

Benchmark proposal: identical machine/runtime/test account/data/network; 10 cold and 10 warm launches, 30 chat switches/scrolls, 1,000-message fixture where supported, 10-minute idle and proposed 8-hour soak. Measure p50/p95 startup-to-usable and UI latency, total process-tree RAM/CPU, installer/runtime/update size, connectivity loss/recovery, drafts, no duplicate sends, all current modules. Preserve raw evidence and versions. Agree quantitative thresholds before measurements. B must preserve functions/security and demonstrate meaningful startup/availability benefit without material resource/latency regression. C needs material advantage justifying duplication. Otherwise maintain A.

Track each ID with owner/reviewer, baseline HEAD, paths, evidence, status, blockers and next action. No claim of completion from task assignment or offline fixture alone.
