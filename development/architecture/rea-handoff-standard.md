# REA evidence-to-engineering gate — 2026-12-15

Applies across DICE tracks (Lark, Monograph and other references). Keep private captures, binaries, credentials, endpoints and staff data outside Git; put independent findings, evidence identifiers and limitations in repository-visible handoffs. Never copy proprietary code/assets.

1. Intake: identify task, baseline HEAD, owner/reviewer, allowed paths, source product/platform/version, findings, evidence and limitations. Read the applicable handoff; do not assume ignored analysis files are present in a new worktree.
2. Architecture: compare feasible alternatives for UI reuse, maintainability, performance, security, compatibility and migration. Record proposed ADR and measurable acceptance criteria. Review original evidence and unknowns. Until accepted, permit bounded research/prototypes/benchmarks and safe maintenance only; no architecture-dependent expansion.
3. Implementation: bind requirements to source evidence or provisional contracts, owner paths, tests and expected results. Share API/state contracts across workers and preserve operating releases.
4. Independent QA: review the architecture choice and evidence, not only code. Record reviewer (distinct from implementer), revision, measured results, negative tests, unresolved blockers and original/candidate comparison.
5. Release: separate implementation, regression, reference equivalence and production readiness; require real OS tests, signing, provenance, rollback and applicable authorization. No unapproved deployment or commit/push.

Repository-visible handoffs, ADR and plans live under development/architecture. New worktrees must receive the current revision before starting relevant tasks. Use the JSON record and structural gate checker:
- node development/tools/check-rea-gate.mjs development/architecture/rea-handoffs/windows-desktop.json preflight
- node development/tools/check-rea-gate.mjs development/architecture/rea-handoffs/windows-desktop.json architecture
- node development/tools/check-rea-gate.mjs development/architecture/rea-handoffs/windows-desktop.json release

Preflight is not architecture approval. Gate checks validate the recorded status and required references, not the truth of evidence. Independently verify evidence before accepting a decision or release; record explicit blockers. Failed gates block the corresponding scope, not unrelated maintenance. Use the same record structure for other tracks.
