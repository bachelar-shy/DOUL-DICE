# DICE self-hosted CI bootstrap (2026-12-19)

This branch starts an isolated CI pilot from the remote historical main. The live test server is newer and **must not** be deployed from this branch.

- The runner is repository-specific, unprivileged, in the existing CI Docker context without Docker socket, production mounts, or secrets.
- Only reviewed branch pushes are allowed for this pilot; no fork/PR workflow runs on the persistent runner.
- Basic API, synthetic data safety and browser checks are automated. Existing extensive PostgreSQL/Docker and browser regression suites remain in source. Docker-dependent tests need an independently isolated execution strategy before they become a release gate.
- No production deployment, credential, runtime paths or release pins are included in this pilot.
- Final CD must promote the exact CI-built complete release (including backend and frontend) through the existing generation-checked deployment authority, after baseline synchronization and verified rollback. Current solo-user endpoint remains unchanged.
