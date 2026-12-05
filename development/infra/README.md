# Portable fixture
Build from the development directory (the v0.0.23 source root) with `DOCKER_BUILDKIT=0 docker build -f infra/Dockerfile -t dice-fixture:dev .`.
Test without external network or published ports: `docker run --rm --network none dice-fixture:dev npm test`.
The fixture listens only on container loopback. Do not publish this demo or place production data in it.
The production container image, persistent volumes, gateway, PostgreSQL, media and secret management will be designed after the protocol and identity ADRs. Validate ARM64 and AMD64 separately.

2026-12-02 verified: Linux ARM64 image build/test and Mac-to-Linux SQLite snapshot restore pass. Linux AMD64 base image runs in emulation and passed source-streamed API/restore tests; legacy Docker builder failed to produce the AMD64 image. Configure a supported multi-platform builder in a later isolated environment; independent-host migration and production-data recovery are not yet verified.

## PostgreSQL password pilot backup rehearsal

Use `node infra/verify-postgres-pilot-backup.mjs SNAPSHOT_DIRECTORY` with a completed private backup directory containing the manifest and both archives. The tool checks archive digests and size, SQLite integrity and credential counts, and actually restores PostgreSQL into a disposable network-disabled container. It verifies that password-backed account IDs match the domain roster and that restored attachment bytes match the inventory. Its result contains counts and check names only.

The rehearsal requires the locally cached `postgres:17-alpine` image. Its database fits in a capped 768 MiB temporary volume. A completed rehearsal confirms the captured pair is restorable and internally consistent. A coordinated service write pause is still required for a cutover checkpoint across both databases. Keep both files and the manifest together, and protect any remote destination with organization-approved access and encryption. Rehearsal does not reconnect an operating service or reinstate sessions.

Run the synthetic restore and rejection cases with `node tests/postgres-backup-restore-v024.mjs`.
