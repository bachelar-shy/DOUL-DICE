# ADR-006 — Desktop architecture
2026-12-15 | PROPOSED, not accepted. Main b6ad082; Windows candidates based on c6a63a9.

Reference: rea-handoffs/lark-desktop-20261211.md. Existing DICE installer: WinForms/WebView2/NSIS, signed catalog and Authenticode design. Separate WinForms messenger: fixture/read-only client and simulated writes. Neither has completed Windows release validation.

| Option | Reuse/maintenance | Performance/security | Decision |
|---|---|---|---|
| A Remote WebView2 | Existing shared UI, least change | Network startup; validate current update/TLS | Preserve as control and pilot baseline |
| B Local shared web UI + native WebView2 shell | One UI source/build, native OS integration | Potential startup benefit; signed assets, origin/CSP/bridge/API compatibility and fallback required | Preferred experiment, not accepted |
| C Separate native WinForms messenger | Duplicate UI/state/localization/QA | Benefit unmeasured, separate auth/sync risks | Preserve as bounded benchmark only |
| D Bundled Chromium/Electron-like shell | Shared UI; bundled runtime | Larger runtime/update footprint, CVE patching and sandbox/bridge QA | Reconsider if WebView2 inadequate |

Compare A/B/C under identical Windows hardware, runtime, supported feature scope, test data and network. Unmatched C functionality is not comparable. Require raw performance/functional/security evidence and an independent reviewer before accepting ADR. Benchmark first; no expansion of native messenger or other architecture-dependent production UI until decision. Safe existing maintenance and isolated prototypes permitted. No source/artifact deletion.

B uses existing common UI, shared API/auth and native shell. Local UI does not guarantee offline data or performance. Validate local asset signature/version/atomic fallback, trusted API origin, CORS/CSP, session revocation, bridge allowlist and per-account isolation. Cache/outbox is a separate security decision; no production endpoint/schema or retention change. No new release/signing without approval.
