# DICE

Independent workplace messenger for DOUL. Active application source is in `development/`.

## Local verification

Run these commands from `development/` with Node.js 26. The test servers and generated databases use disposable fixture data.

```sh
npm ci --ignore-scripts
npm test
npx playwright install chromium
node infra/run-regression.mjs browser
node infra/run-regression.mjs postgres
```

PostgreSQL regression uses Docker with isolated loopback test ports. Production credentials, site addresses, configuration, databases, backups and REA evidence are stored outside the repository.
