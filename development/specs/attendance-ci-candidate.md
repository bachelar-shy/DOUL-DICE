# Attendance candidate build and CI commands

This note defines portable checks for the current feature candidate. It does not authorize publishing, release catalog changes, or production configuration changes. The candidate extends the existing CI workflow with Attendance checks; the host operator owns runner provisioning.

## Build and test

Run on a clean checkout of the reviewed candidate branch with Node.js 24 or newer and the pinned dependencies from `package-lock.json`:

```sh
cd development
npm ci
npm run test:workplace-attendance
mkdir -p "$RUNNER_TEMP/dice-ui-release"
npm run build:web-ui-release -- "$RUNNER_TEMP/dice-ui-release"
```

The test command runs the Attendance unit and fixture suites, shared web UI cache compatibility tests, and browser workflows for generation upgrade/offline rollback, punch queue recovery, report scoping, readiness, correction review, day-boundary cases, and Workplace admission/navigation. It uses synthetic fixture identities (`office`, `field`, `night`, `lead`, `alternate`, `outside`, `unassigned`, `minh`, `test-08`, `test-09`, and `test-10`) with explicit role and denial tests. These identities do not populate the runtime enrollment list. The runner needs the pinned Playwright package, matching Chromium browser, and loopback binding for the shared server/cache tests; it does not access production. This restricted local sandbox denies loopback `listen` with `EPERM`, so those shared server tests require the authorized self-hosted runner.

The build command writes one immutable JSON release artifact named for its content-derived build ID to an existing directory. It never overwrites an existing file and does not deploy. Preserve the output and record both the embedded `build` and the artifact file SHA-256. The release parser in `services/web-ui-cache.mjs` verifies all asset hashes and the aggregate build identity.

## Workflow behavior

`.github/workflows/dice-ci.yml` runs the Attendance suite on the reviewed feature branch after the existing unit, data-safety, release-build, and browser-smoke checks. It also runs the Workplace REA handoff **preflight**; architecture and release review entries remain pending and are not marked accepted. The workflow keeps `contents: read`, the isolated self-hosted runner labels, pinned GitHub Actions, and `persist-credentials: false`.

The existing release artifact contract is unchanged: after all checks succeed, CI archives the exact committed `development` source, includes the generated UI manifest and source commit, computes `SHA256SUMS`, and uploads it privately for three days. Any failed check prevents packaging and upload. The workflow contains no deploy, release-catalog, or pin-changing step.

## Candidate artifact check

For a concrete output directory, validate the artifact with the same release parser:

```sh
node --input-type=module - "$RUNNER_TEMP/dice-ui-release/BUILD_ID.json" <<'NODE'
import { readWebUiRelease } from './services/web-ui-cache.mjs';
const release = readWebUiRelease(process.argv[2]);
console.log(JSON.stringify({ build: release.build, assets: release.assets.length }));
NODE
shasum -a 256 "$RUNNER_TEMP/dice-ui-release/BUILD_ID.json"
```

Replace `BUILD_ID.json` with the filename printed by the builder. CI should retain that artifact and the test summary as private workflow artifacts. Do not store runner credentials, account data, deployment logs, or production configuration in the repository or artifact.

## Release boundaries

- The current `main` branch is historical and is not a release source. CI must check out the reviewed feature candidate by its exact revision; it must not deploy `main` or select the newest artifact implicitly.
- Do not add production credentials to repository or workflow variables. The runner can build and test without production access.
- The release workflow must keep the existing manual release approval, exact artifact digest, backup and rollback checks, two-person operator/verifier assignment, and fresh authorized release session. The test job should have no deployment permissions.
- The live generation 6 artifact remains immutable at build `500817707f67c7c56045b6df31e670bcd8767d80a89f498990352fd27e6209be`. A candidate forward release retains it; rollback restores that exact active build and the prior approved runtime configuration. Never replace or prune the generation 6 artifact during candidate preparation.
