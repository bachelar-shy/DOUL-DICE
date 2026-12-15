# Windows hybrid prototype — response to Neon code review of e872078

Historical record for commit a4598dc only; subsequent changes and evidence are recorded in windows-hybrid-rereview-remediation-20261215.md.

Scope: isolated research branch under proposed ADR-006. No production authentication,
server routing, web UI, installer or operating data changes. The former WinForms
Messenger remains retired. This is not architecture acceptance.

Reviewer evidence: Herdr t2h, Gemini 4 Neon High, 15 Dec 2026 at 19:58 ICT,
private report herdr-command/work/windows-native-messenger-20261215-qa/review-e872078/NEON-REVIEW.md.
Review: 2 P0, 10 P1, 3 P2. Independent reviewer must recheck this response.

## Finding-by-finding disposition

| ID | Severity | Implemented / tested in this batch | Residual gate |
|---|---|---|---|
| F-04 | P0 | Separate signed fixture observation binds challenge, origin, exact manifest digest/key, build, version, sequence and API contract. 120s monotonic lease checked on activation/selection/asset read; same-instance snapshots invalidated on floor change. | Actual authenticated production negotiation, rolling-deploy/multi-process invalidation, CSP, full GUI integration and real API/auth remain BLOCKED. |
| F-12 | P0 | Separate pre-provisioned signed authority floor outside cache; refuse missing floor; never reset on active pointer loss; floor-first switch; recovery of exact signed target; server-time observation rather than local wall clock; manifest renewal tested. | A separate file is not a protected monotonic counter. Replacement of both signed state and stale authority observations must be prevented by live authoritative freshness and OS-protected anchor. Actual power loss and deployment remain BLOCKED. |
| F-01 | P1 | Domain-separated signed messages, SHA-256 SPKI key IDs, bounded historical/rotated key ring, separate authority key, exact approved manifest key, rotation test and wrong-domain/key negatives. | P-256 retained only for portable .NET 8 fixture; existing product Ed25519 untouched. Production key lifecycle, revocation, trust provisioning and algorithm integration pending ADR. |
| F-03 | P1 | Stream callback with signed size-bounded buffer, ReadExactly and one extra-byte rejection. Short and oversized responses tested. | Real HTTP streaming downloader must use response-header mode, timeout/cancellation and transport limits. |
| F-05 | P1 | Snapshot carries version, digest of build, sequence, expiry, MIME and signed query aliases. Exact origin/GET and lease checked; cloned result bytes prevent caller mutation. | Cross-process/session invalidation and actual WebView2 response integration pending. |
| F-06 | P1 | Reviewed declarative inventory of 77 static routes, matching strict Node/C# grammar, signed aliases, pinned server source digest; drift and literal module dependency tests. | Production server source remains unchanged. Shared authoritative routing inventory and arbitrary runtime dependencies/media require later joint integration. |
| F-07 | P1 | Content-addressed sweep of exact retired hashes and recognized interrupted temp names, separate pointer-temp sweep, 20 MiB/220-object staging quota, report cleanup failure; tests for stale objects/temps and oversize. | Real OS cache quota/retention, ACLs, power-loss and AV sharing behavior pending. |
| F-08 | P1 | Check existing ancestors and links before directory creation, reject dangling lock links, deny linked root before writing, bounded Windows sharing-violation retry and share-delete reads. | Portable path checks cannot defeat all TOCTOU races. Windows handle-based no-reparse open, ACL/owner and actual sharing tests pending. |
| F-09 | P1 | Separate stage and short commit locks (commit lock tied to shared authority floor); no network callback under commit lock. Existing selection succeeds inside staged transfer callback. | Concurrent native windows/processes, cancellation and stress tests on NTFS pending. |
| F-10 | P1 | Deleted/corrupt active pointer repairs from signed target constrained by separate floor. Interrupted floor/pointer switch falls back instead of executing mismatched UI; missing floor fails closed. | Actual independently protected anchor and real Windows crash durability pending. |
| F-11 | P1 | Deduplicate per-snapshot reads/hash by SHA-256; report portable store-only selection timings separately. | Windows NTFS/Defender cold I/O, archive-vs-loose-file and total process memory not measured. |
| F-14 | P1 | 4 discarded warm-up pairs; 30 measured fresh-context/reload samples per arm; alternating order and raw logs. Explicitly diagnostic, with same HTTP cache-disabled fixture and no Windows speed claim. | Deciding Windows benchmark must follow the separate acceptance protocol; real HTTP caching/TLS, native startup and total memory required. |
| F-02 | P2 | Canonical low-S P-256 fixture signatures; high-S alternate rejected, payload identity independent of signature. | Product Ed25519/production key policy remains separate. |
| F-13 | P2 | Added future/expired activation, below-floor, multi-digit version, deletion, renewal, missing anchor, interruptions, key rotation and negative transport tests. | Windows lifecycle and live authority tests still required. |
| F-15 | P2 | Mock same-origin bearer/sessionStorage, cookie/CSRF, SSE, multipart upload and logout/revocation checks for both arms. | Real DICE session/SSO/refresh/revocation, WSS/SSE, all modules/media and multi-account Windows acceptance remain unverified. |

The fixture GUI still deliberately uses the previous embedded bundle loading path.
The signed store/observation prototype is compiled but NOT wired into production
or live WebView2 startup. Do not use this report to approve the architecture or release.

## Next production contract (proposal only, not implementation)

1. Establish approved HTTPS origin and actual TLS identity using OS trust. Obtain
   challenge-bound, signed freshness metadata over authenticated transport, with
   exact UI generation/build digest, API capability contract, sequence, current
   authorized signing key, and server time. Existing product release signing and
   trust-root policy must be reused or explicitly revised by ADR; no test keys.
2. Separate immutable release manifests from short-lived freshness authorization.
   Server authority must refuse obsolete generations; persist independent
   anti-rollback state protected by Windows account/OS mechanisms, with explicit
   recovery and key rollover. Do not use a wall clock or an untrusted cache file
   alone as the authority. Failure/absence/expiry selects authenticated remote UI.
3. Pin UI/API compatibility for each navigation/session. Require the API to
   enforce an explicit compatible generation/contract on requests; rolling
   deploys must either serve compatible API generations or return an explicit
   stale-generation result before business mutations. Never silently execute old
   local scripts against new incompatible API. Coordinate invalidation across
   all native windows and processes; preserve drafts and use remote reload rather
   than unsafe mixed resources. Treat SSE/WSS and session refresh as separate
   acceptance cases.
4. Intercept only release-authorized static GET routes; preserve real API/auth,
   session and TLS handling. Require reviewed CSP (remove unsafe inline where
   feasible), no arbitrary host-object or origin bridge, signed MIME/query
   aliases, atomic activation and authenticated fallback. No live interception
   until independent architecture and security review.
5. Windows test harness must validate actual origin/lease and floor protection
   before wiring the signed store into the GUI. See windows-hybrid-windows-benchmark-protocol.md.

## Verification evidence

Private directory: herdr-command/evidence/windows-hybrid-review-fixes-20261215.HNTtiR.

- security-hardening.log: 70/70 signed update, recovery and negative tests;
  portable .NET 8 build, zero warnings/errors. 75 unique objects for 77 routes;
  one changed object 47,135 bytes, base content 1,704,873 bytes.
- regression-hardening.log: 21/21 Node tests; Windows x64 fixture cross-publish
  succeeds. DLL SHA-256 c980192e1bb4ebe73560860a3f8962279b84843744451072c3cdb15f6cff33d9.
- regression-build-final.log: 22/22 embedded bundle parser tests, deterministic
  bundle byte comparison; bundle SHA-256 c0297933eaf17ecce34eda13955659331711a1ea824fc2405af70dcef272cc5f.
- browser-final.log / origin-benchmark-final.json / browser-smoke-final.json:
  120 measured document loads (30 per mode per condition), 4 discarded warm-up
  pairs. Both synthetic cookie/CSRF/upload/SSE/logout probes pass; 59 startup
  asset requests, no script errors. Store-only 30-run diagnostic (macOS warm
  process/filesystem): p50 2.85 ms, p95 3.31 ms. Not a Windows cold-start metric.

| Mac Chromium diagnostic only | Remote p50 / p95 ms | Local p50 / p95 ms |
|---|---:|---:|
| Fresh browser context | 52.66 / 58.38 | 46.75 / 53.72 |
| Document reload | 33.38 / 43.36 | 29.82 / 33.17 |

These are not combined store + renderer measurements. Loopback HTTP, no HTTP
cache in either arm, in-memory intercepted static bytes; no product throughput or
real Windows advantage established. The benchmark protocol is a proposal and has
not been executed. Independent re-review requested before any stage advance.

Context7: Microsoft .NET documentation for TimeProvider monotonic elapsed time
and Stream.ReadExactly; indexed current docs used because exact .NET 8 version
unavailable, verified against actual SDK 8.0.425. Previous verified Node.js,
Playwright and WebView2 references remain applicable. No new package dependencies.
