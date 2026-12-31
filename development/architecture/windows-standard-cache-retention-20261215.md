# Standard HTTP cache: release continuity and guarded refresh

Scope: research branch feature/windows-standard-cache-20261215 based on
eb26771. No production change, deployment, push, main merge, live account,
or approval of ADR-006. Context7 checked the official WebView2 settings/UDF
guidance and MDN import map documentation. Exact WebView2 SDK docs not
indexed; actual installed SDK cross-build used. Standards-based A1 remains
the preferred candidate for actual Windows evaluation.

## Independent review follow-up

Neon eb26771 report: C-01 through C-07. This batch implements scoped
improvements; independent re-review still needed.

| Finding | Change / evidence | Remaining |
|---|---|---|
| C-01 | Invalid If-Match explicitly rejected with 412; identity-byte strong ETag, Vary: Accept-Encoding, no-transform; HEAD, validator order and malformed hash tests pass. | Real production proxy and gzip/br semantics require verification; no-transform alone does not prove proxy compliance. |
| C-02 | Standard per-document import map pins all registered JS module URLs, including relative module dependencies. Dynamic CSS uses document-local versionedStaticUiPath helper in actual navigation and Phase 2 host. Single/double quoted static HTML attributes supported. Current CSS has no url()/@import dependencies; builder rejects those for explicit future versioning. Actual Calendar, Mail, Projects, Decision static graph and three CSS files loaded with 13 exact hashed HTTP requests. | Bounded shell markup grammar; arbitrary future dynamic URLs, workers, CSS imports, unregistered references and LiveKit SDK not covered. Full authenticated Phase 2 workflows require pilot tests. |
| C-03 | Explicit immutable release artifact builder with exact content verification; no overwrite; retained catalog permits up to three additional releases. Old/new nodes preconfigured with both artifacts can serve exact old and new hashes. Real Chromium old/new module and CSS load across opposite-node switch passes. Disabled capability remains 404 even for retained asset. | Actual multi-node publication/retention configuration, current artifact promotion, persistent shared store, authorized lifecycle/retention, API compatibility, revocation and deployment integration not implemented. This is a bounded static continuity prototype, NOT a production rollout solution. |
| C-04 | Document build/generation metadata and server info; guarded Windows same-semver UI update detection and two attempts per generation, rejects stale/inconsistent target, rechecks active actor and unchanged document. Legacy version-only behavior retained. Host objects explicitly disabled; startup errors distinguished. Cross-build passes. | Generation needs trusted monotonically increasing deployment configuration. Production contract not enabled. Tasks/Calendar/Mail/Projects still deliberately defer automatic reload until their work guards are proven. Actual WebView2 runtime/session/refresh not tested. |
| C-05 | Correct interpretation of previous benchmark below. | Actual Windows phase-separated benchmark with restored session and LAN/WAN/TLS, CPU/RAM remains pending. |
| C-06 | Candidate root HEAD and static method 405 with Allow implemented. | Other legacy routes unchanged. |
| C-07 | Prior hybrid research retained unchanged. | Custom updater findings not fixed or shipped. |

## Static publication model (proposed operational workflow)

1. Build from reviewed release source using
   node development/tools/build-web-ui-release.mjs EXISTING_OUTPUT_DIRECTORY.
   The resulting build-id.json contains original source HTML and exact static
   asset bytes with hashes. The output artifact is immutable by convention and
   atomic no-overwrite creation. A repeat build verifies and reuses the same
   artifact. Hash is content identity, not a release signature or proof of
   publisher authenticity.
2. On all rollout nodes, prepublish and validate the approved current and
   candidate artifacts, with bounded retained list; pass retained artifacts
   explicitly to createWebUiCache before switching HTML. The prototype does
   not scan folders, prune artifacts, auto-discover releases, or change an
   active deployment. Active source remains the local reviewed source tree;
   future production pipeline must verify that it matches the approved artifact.
3. The server emits fresh no-store HTML containing build identity, numeric
   deployment generation, and an import map. Modules and dynamic styles keep
   that document's exact content addresses. Unchanged bytes retain their URL.
   Base static bytes use private immutable/no-transform; gated assets revalidate
   and evaluate current capability before 304. API and personalized data stay
   no-store. Cache retention is not authorization or instant recall of already
   cached base resources. Do not place sensitive data in static assets.
4. Keep previous resources until the agreed active-page support window expires.
   A missing retired hash fails closed (404), never substitutes current bytes.
   Retention count of three is a research bound, not an approved time-based
   retention policy. Rolling API compatibility and safe rollback remain required.
5. Native guarded refresh uses document build/generation, not just a possibly
   newer /api/info version from another node. It requires current authenticated
   actor, known-safe Messages view, idle/clean state and a strictly increasing
   generation. Two attempts per target are bounded; older or inconsistent
   generations do not trigger loops. Server semver downgrade stays blocked;
   any production rollback needs a separately reviewed policy.

## Final tests and evidence

Private evidence:
herdr-command/evidence/windows-standard-retention-20261215.U1ZFNl/
- regression.log: 35/35 Node tests; deterministic artifact publish then reuse;
  build e5f14bc73f7c40c7160cdf943cf97c7faa6450b3c5ce6cae3c3e405bb5e47f53,
  76 static assets plus HTML. Windows x64 cross-publish passes, Dice.dll
  SHA-256 a8771c1b4e21cb94a0e66fcd0429991900f066c71104504aa09a8836db870acc,
  reserved dice.invalid URL, unsigned research build.
- retained-browser.json: Chromium 159 real same-origin HTTP, strict CSP import
  map hash, old document/new node and new document/old node both load their
  own lazy module, relative child and CSS. Current disabled capability 404.
- actual-graph.json: actual DICE Calendar, Mail, Projects and Decision source
  modules and dependency closure, plus three styles; 13 exact versioned
  responses, zero page errors. Static-only fixture, not authenticated workflow.
- actual-app-smoke.json: actual isolated DICE SQLite shell, 59 static resources,
  first transfer 842657 bytes; second 0 bytes, login successful, disabled
  Phase 2 import denied, build/generation metadata matches, zero page errors.
  Two visits only; not a new statistical performance benchmark.

## Prior 240-sample timing correction

Independent review C-05 correctly cautions against attributing the whole
warm authenticated timing difference to HTTP caching. In the earlier
eb26771 evidence, login-visible p50 is A0 31.59 ms, A1 26.62 ms, B1 36.34 ms,
B2 37.64 ms. A1 saves 4.97 ms (15.7%) vs A0 for this loopback phase;
the previously reported 30.0% overall reduction includes variable synthetic
login/API hydration and is NOT an isolated cache-speed benefit. The 0 static
transfer bytes and persistent browser cache reuse are direct observations.
Do not treat simulated interception latency as native WebView2 performance.
Real Windows measurements must separate document/static readiness, restored
session/API hydration and user-visible readiness, with equivalent request
counts, measured WAN/TLS and process-tree private working set.

## Actual Windows gate

The Mac mini inspection did not find the named local Windows VM tools or
Parallels/VMware/UTM/VirtualBox apps. No authorized Windows x64 test endpoint
was established. Do not use Home MCP or production desktop data as a
substitute. Windows x64 cross-build is not execution. The standard cache
switch remains isolated fixture-only; no release gate is waived.
