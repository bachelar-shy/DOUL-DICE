# dice engineering contract
- AI leads analysis, implementation, QA, and bounded deployment. Ask the owner only for irreversible production decisions, paid/external accounts or signatures, access approvals, and data/retention policy decisions that cannot safely be assumed.
- DICE remains independent of external messenger protocols. Owner decision 2026-12-05: integrate DOUL Task and DOUL Auth on integration/doul-task; do not integrate the supervision app, mutate existing production DOUL services, or ingest staff messages outside authorized interactions. All release gates remain in force.
- REA informs familiar Lark interaction design, not private server reconstruction. Mark observations, public references, hypotheses, and tests separately.
- Parallelize independent work with explicit ownership: services/ (backend), apps/web/ (web), apps/mobile/ (native), analysis/ (research), infra/ (deployment), tests/ (QA). Agree on API/schema contracts first. Avoid simultaneous writes to a shared file. Integrate and run regressions before declaring complete.
- Keep synthetic prototype loopback-only. Production identity, authorization, TLS, key handling, backups and observability require explicit release gates.
- Code must run independently of Mac hardware. No server IP in released client. Preserve message/user identifiers and validate migration/rollback.
- No unrequested commit/push, public endpoint, system configuration change, or real data migration. Report blockers and assumptions.
- Each iteration: update backlog, implement, test, inspect, record evidence; distinguish automated tests from real device and cross-host tests. No claim of unattended development.

## Lark UX evidence gate
Lark app's actual interaction and screen analysis precedes design acceptance for each corresponding dice UI feature. Public documentation and package metadata are background only; neither satisfies the gate. Backend reliability and infrastructure may progress independently, but do not finalize a UI or assert Lark parity without actual observation, explicit gaps and a corresponding verification scenario. Preserve existing code until evidence-based revisions can be made.

## REA reconstruction release gate
Follow analysis/rea-reconstruction-standard.md. A manual feature list or an AX screenshot is not a complete research result. Use target-appropriate REA structural and feature tracing, matching original/candidate observations, authenticated evidence and obligation/coverage evaluation. Track implementation status separately from equivalence and production readiness. A feature may enter independent engineering with an explicit provisional spec, but cannot be called Lark-equivalent while corresponding evidence obligations remain open. No proprietary server/protocol reproduction or collection of private staff data.

## Active development location
- The canonical application source is `development/`. The source version is defined in `development/package.json`; verify the actual operating version separately through the health endpoint and deployment receipt.
- Site-specific runtime paths, endpoints, account data, credentials, backup manifests and deployment evidence stay in private local storage. Consult the local handoff and `development/specs/release-handoff-v024.md` before deployment.
- Older root-level application snapshots are preserved locally and are not part of the active Git source. A future deployment requires a fresh candidate and verified backup and rollback.
