# K Projects — stage 6 scoped engineering gate and branch handoff
Date: 2026-12-06 ICT. Owner authorized a transition from comparative research to limited independent development with unresolved research in parallel. This is a provisional engineering gate, not a product-parity or release approval. Based on K0_RX_CROSS_PRODUCT_SYNTHESIS_01.md: 8 products, 180 official source records, 45 open original-product runtime questions, 75 selected recovered JS files (13 limited), guided Milient/Projectworks evidence. No signed contract or production financial fixtures available.

## Verified GitHub branch baseline
Remote heads inspected via git ls-remote origin; local remote refs matched at inspection:
- main 1b4a5ad67b5a178e08bd6893bab7dac03e0c875f
- integration/native-tasks-next 862779cbc8b6d6e08e353c59503d369d33c01428
- integration/phase2-rc e9b23c7bf623201982da325226b5ad3e27b9d00b
- feature/calendar 85b7a9fd3fd17600332fb9656b0601c6cb619c6b
- feature/mail 23d8da95f80b93614efe6e432900509dbedddd2d
- feature/project-decision e5cf3c63134ea7f0be499bdb24ebc29829c40259
- integration/doul-task remote 1b4a5ad; older local 841da1a not authoritative.
Common contract path development/specs/projects/COMMON_PROJECT_CONTRACT_V1.md in native-tasks-next, Calendar, Mail and Decision branches; identical SHA256 381a65b495b2aedde1f565c010ea793d2e599a310817367185fe11c1b9c0f1ba. Read each module PROJECT_LINK_HANDOFF.md and Phase2 COMMON_SNAPSHOT.json. RC intentionally lacks that common spec file but contains its registry implementation (registry.mjs SHA256 a0132d802590a150fc41806e59355442d79fd8d8b48d27e3377df053f5424e65). Local feature/projects fast-forwarded from 1b4a5ad to e9b23c7 without touching other worktrees or losing research. No independent merge of competing feature heads: shared server/phase2 routes and shell diffs overlap. Recheck remote heads, contract digest, module handoffs and RC before each increment and integration. Do not modify A-H/I/J-owned files. Shared deployment and runtime grants require coordinated review.

## Scoped development decisions
- K1/K2 initial additive execution phase planning: own schema dice_project_execution; use existing dice_tasks.projects UUID, active account, member/manager role from actual registry. No duplicate project, member or user master. Member read; current project manager write; no organization admin content override; archived read-only. Project phases are local operational plans, not contract acceptance/earned progress. Forecast dates optional, not an approved baseline. Phase name and state are enough for the initial slice. Use existing project transaction, stream invalidation, immutable identity and audit, optimistic revisions, idempotency. Feature not mounted on shared host yet; isolated route/service fixture.
- Subsequent WBS/baseline, deliverable/issue/QA, resource/time slices may enter independent engineering with explicit interfaces and tests. Exact original workflows, UI fidelity, native source ACL and paired tests still open. Do not finalize a vendor-equivalent UI or duplicate native tasks/calendar/mail.
- K4 commercial calculations, signed contract extraction/approval and supplier payment remain research/validation track. No automatic billable/certified amount, settlement, bank payment, contract approval, VAT/FX policy, actual time inference, or automatic external action. No guessed contractual terms. Contract examples and validation fixtures required before approval.
- K5/K6/K7 release and production migration remain separately gated. No real data, rollout, external account, or paid service. User's 15–30 staff and minimum input constraint maintained. All remaining analysis limits stay explicit, including NPC/PIM installer and authorized tenants.
