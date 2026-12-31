# Standard HTTP cache — legacy cutover, private runtime configuration, relay and media rehearsal

Base e184f2a. Independent Neon review review-e184f2a/NEON-REVIEW.md: no new
standard-cache P0; E-01–E-03 P1 and E-04–E-06 P2. This batch handles E-02,
E-03 and E-04. Native E-01/E-05/E-06 assigned to separate worktree for
independent implementation. No production activation, trust changes or
gate waivers.

## E-02 and E-04 — private configuration and artifact loading

The exact pilot entrypoint now uses a shared configuration reader. The
file must be canonical, regular, service-owned, private and bounded.
The loader checks ancestor directories for trusted ownership and rejects
group/other writable non-sticky ancestors. A root/service-owned sticky
parent is permitted. Open uses O_NOFOLLOW and O_NONBLOCK and compares
the opened file's identity/metadata before/after a bounded read. This is a
trusted local service/operator boundary, not protection against a
compromised service owner, arbitrary ACLs or privileged concurrent writes.
The existing live runtime config's metadata satisfies the rule.
A shared or group-writable SSD parent is not suitable for the configured
artifact directory without a separately reviewed trust arrangement; use a
canonical private path under trusted parents.

The verified active artifact supplies the serving snapshot directly;
the local source is independently read once for exact build parity.
All retained artifacts validate before startup. Invalid config or
artifacts fail closed. Existing no-config deployment behavior remains.
The actual entrypoint supports --verify-web-ui-config CONFIG (no DB
connection, no service listen, no credentials in stdout). Synthetic
configuration tests exercise enabled, omitted and invalid artifact cases.
Read-only preflight with the existing live configuration returned
CONFIG_PREFLIGHT_PASS enabled=false. The full operational entrypoint
was not started because it binds the live fixed port and database.

## E-03 — one legacy build pinned during the initial cutover

The optional legacyBuild field must equal the approved active or a
prepublished retained build identity. Unversioned /ui/ URLs (including
existing legacy query variants) return bytes from this one pinned build,
no-store, or 404 if missing. Hash URLs resolve their exact active/retained
bytes. Current capability gates always precede responses. The new
document has a per-document hash map and strict script CSP. No
unversioned fallback to a different build, no pruning, no auto promotion.
This supports the known current single legacy deployment, not arbitrary
older legacy tabs from multiple deployments. For initial migration,
retain the currently deployed legacy source artifact and avoid changing
API/schema. Keep the legacy pin until the approved legacy-tab support
window expires, then remove it through an approved generation change.
Do not switch traffic back to an original server that cannot serve the
new hashed URLs while versioned documents remain open; rehearse rollback
using a compatibility-capable server and retained builds. Retention
period, rolling API compatibility and actual deployment remain gated.

Actual deployed source-only snapshot: 718 tracked files copied from the
running release source, three candidate-only files retained for registry/
tool compatibility. No data, private config, or deployed dependencies
copied. Old artifact 16540a3fd25acb116227b76c11e26e72e042bc857455a9adeb1d90745fdf1929;
new e5f14bc73f7c40c7160cdf943cf97c7faa6450b3c5ce6cae3c3e405bb5e47f53.
Four route entries changed (three actual source scripts plus a duplicate
phase2 route); 76 static artifacts. In disposable PostgreSQL 17, the real
legacy server module was imported from that source snapshot and the
configured candidate was started with the legacy pin. Fixed local proxy
switched nodes without restarting the browser. Real password login once,
old draft retained and refresh deferred, all 76 old resource byte hashes
verified after switch, old Calendar/Mail/Projects mounted through 10
unversioned requests, same-semver guarded reload, same actor/session,
new modules mounted through 12 hashed requests, zero page errors.
Both first and final runs passed; final includes private artifact loader
hardening. This is an actual changed-static-build legacy cutover
rehearsal, not a changed API/schema migration or production deployment.

## Actual deployed relay source snapshot

The existing :18827 relay source (SHA-256
00a82989915ae4a7c31d6698a6d11b1b756e0a080ad79e008ab8e8c08672996c)
was copied into a private fixture. Only upstream/listening ports changed.
No live traffic or configuration modified. For identity, gzip, br and
gzip+br Accept-Encoding, the actual candidate response retained exact
47645-byte identity payload, expected strong ETag, Vary and no-transform;
304 conditional and HEAD passed. HTML/API no-store, cross-origin and
unknown hash denial passed. Existing live legacy GET separately returned
200 no-store. Tailscale's actual HTTPS layer with configured A1 enabled
is not exercised by this local relay test.

## Media integration

The existing verified LiveKit 1.13.11 ARM64 binary and existing disposable
PostgreSQL 17 image were used, explicit isolated CI Docker endpoint and
loopback-only test services. Existing meetings-integration-v025 suite
passed 41 checks, including authentication/room admission, actual
two-browser fake-device audio/video, attendance permissions, 8/12
participant thumbnail publishing and twelve decoded subscriptions,
ringtone preferences, reminders, and browser error checks.
Recording provider is mocked; not production WSS, Windows media,
real devices, external network/TURN or Egress. No live media accounts.

## Test totals and evidence

Private .packaging-research/https-trust-evidence/:
- legacy-to-cache-pg.log and legacy-to-cache-pg-final.log, source receipt
  and private source-only snapshot: pass, scope above.
- configured-release regression: prior 45 pass.
- private-config-regression.log: 49 targeted tests pass.
- full-node-regression.log: first full run 502/504. Both Mail revalidation
  VM tests lacked the newly used shared path helper; the test harness now
  executes the actual helper in legacy context. Production guard unchanged.
- mail-revalidation-fixed.log: 2/2; full-node-regression-final.log:
  504/504, no failure.
- deployed-relay-report.json, deployed-relay.log: pass.
- isolated-media-integration.json and log: 41/41 pass.
No release gate waived. Full Node suite is not equivalent to every
browser workflow, actual installed Windows signed update, native parity,
or production proxy/TLS/identity acceptance.

## Remaining approvals and bounded technical work

A1 standard HTTP cache is preferred based on actual A0/A1 Windows warm
performance, common source and avoiding custom interception defects.
A0 remains baseline. B1/B2 remain preserved research and C separate
messenger was retired; no unsupported claims of equivalent native
performance. ADR-006 still proposed; update decision criteria and obtain
independent architecture approval rather than falsify comparison gates.
No authorized code-signing identity on tested hosts, signed catalog
configuration absent. Approved publisher/keys and authorized HTTPS pilot
with synthetic accounts are required for actual signed lifecycle and
authenticated Windows WSS/OS integration. Production retention, first
cutover/rollback procedure and owner release acceptance still required.
