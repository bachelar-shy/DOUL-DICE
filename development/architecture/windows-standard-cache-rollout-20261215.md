# Standard cache: offline rollout preflight and authenticated PostgreSQL integration

Research scope: feature/windows-standard-cache-20261215, based on 6fa0e50.
No live deployment, production database, account, installer signing, or ADR
acceptance. Prior Neon independent source/evidence audit: review-6fa0e50.
Its D-01 through D-05 are addressed as follows; final revision remains subject
to independent acceptance and actual Windows/production gates.

| Review item | Result in this bounded batch | Remaining constraint |
|---|---|---|
| D-01 | Existing asset and capability checks precede 405/validators. Unknown candidate static paths and disabled routes return 404/no-store for GET, HEAD and POST. | Actual proxy behavior not tested. |
| D-02 | Document server version plus build/generation metadata; legacy-to-cache transition including same semver, newer cached generation with same build, cached-to-legacy on strict version advance, bounded retry and actor/work guards. Same generation with different build remains rejected, including newer semver: globally monotonic generation is required, not an unsafe implicit reset. | Trusted production generation/promotion and live rolling refresh remain open. Automatic reload still defers non-Messages workspaces. |
| D-03 | Actual isolated PostgreSQL 17.12 password-authenticated pilot, Calendar/Mail/Projects mount, versioned module requests, ordinary navigation with restored session and zero repeat static transfer, actual same-generation refresh poll without reload. | A live authenticated rolling-node update/new-generation reload and real Windows WebView2 remain untested. |
| D-04 | Server-disabled module routes/hashes omitted from document maps. Candidate script CSP uses self plus exact import-map hash rather than unsafe-inline; real fixture mounts pass. Legacy script policy unchanged. | Other untested workflows, production proxy, and permission changes require review. Static assets are not user authorization. |
| D-05 | CSS dependency rejection also applies on retained artifact validation; bounded file size corrected; HTML guard rejects reserved metadata and base tags; symlinked artifact file rejected; concurrent identical publication reuses verified artifact on EEXIST; shared capability classification and root HEAD length. | Bounded current shell grammar, not general HTML/CSS bundler; trusted local artifact paths required. |

## Deployment preflight (offline, not release approval)

check-web-ui-rollout.mjs verifies an explicitly reviewed plan JSON against local
staging directories. It requires a strictly newer generation for a changed
static build; previous retained generations are older and distinct. Each
staged node must have actual artifact files for every approved build and
both staged source trees must reconstruct the matching artifact identity.
It builds both serving snapshots with the same retained set. This is a
static-change preflight, not backend-only version management, authentication
of publisher, live node distribution, or proof of API compatibility. The
operator must supply and approve the plan, and the path tree is trusted local
staging. No activation, automatic deletion, or pruning is implemented.

Evidence: actual Git source snapshots eb26771 and 6fa0e50 in two offline
staging directories, both with both artifacts; four source/node preflight
receipts passed. Unit negatives: missing/wrong artifact, changed source,
duplicate node, invalid path, non-monotonic generation. Plan generations
1 and 2 are synthetic values only. Backend/schema compatibility must be
separately verified before any deployment. A count cap is not an approved
time-based retention policy.

## Final evidence

Private directory:
herdr-command/evidence/windows-standard-rollout-20261215.lq2QaY/

- rollout-plan.json, rollout-receipt.json, rollout-preflight.log: static
  preflight for two source snapshots and two staging copies.
- regression-http-final.log: 42/42 targeted Node regression tests passed,
  including final unknown-route negative. Earlier regression-final.log:
  41/41 before that extra negative, plus successful Windows x64 cross-publish
  (reserved dice.invalid origin, unsigned research build). Dice.dll SHA-256:
  37897944b629525232f092f6308870690297bf51434356ad4161b664c38bb0e4.
- postgres-cache-browser-final.log: real isolated PostgreSQL 17.12 CI fixture
  with network none, no published port, temporary synthetic identities and
  password login. The existing harness removed its own disposable container.
  Run with DICE_QA_PG_VERSION=17 DICE_PHASE2_HOST_FIXTURE=1
  DICE_STANDARD_WEB_CACHE_FIXTURE=1 and DICE_CHROME_PATH pointing to an
  authorized installed Chromium executable; node tests/pc-web-pg16-tasks.mjs
  from development. The focused branch returns after the cache browser test;
  it does not claim completion of the entire existing integrated suite.
  Actual Calendar, Mail and Projects mount passed; 12 distinct versioned
  module requests; initial measured base-static transfer 842657 bytes,
  repeat 0 bytes; one password login with actual session restoration;
  one authenticated same-generation refresh check with idle threshold
  accelerated in test only; zero page errors. The pilot test switch is
  explicit in the fixture caller; existing production runner does not
  enable or expose it. Flags alone are not a security boundary against
  someone deliberately changing the runtime configuration.
- retained-browser.json and actual-graph.json: rerun of old/new static
  continuity and actual module graph (13 resources) passed.
- cache-update-browser.json: synthetic menu update still transfers only
  one new/changed script; standard remote cache and remote HTML with local
  static resources pass synthetic authorized WebSocket and server logout
  denial. Full-local-HTML Chromium LNA gate remains blocked.
- Browser and native build logs preceded the final absent-route guard;
  final HTTP regression and PG browser run include that final guard.
  Web and native source asset bytes used for the earlier browser/build
  tests were not changed by that guard.

## Remaining release gates

Actual Windows x64 test host, real WebView2 session, TLS/WSS and LAN/WAN
measurements with phase-separated readiness, native OS integration,
authenticated rolling deployment/API compatibility and rollback, production
artifact promotion/retention, live proxy/cache validation, independent
architecture/release approval and signed installer. No production deployment
or acceptance of ADR-006. Existing custom signed hybrid research remains
preserved, not fixed by this branch. Do not claim actual Windows results
from the cross-build or Chromium observations.
