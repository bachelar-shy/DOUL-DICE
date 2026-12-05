# Admin console development — waves 2 and 3 (v026 candidate)

## Scope
Continue wave 1 under the v8 analysis baseline of 87 obligations. Commercial features remain in the analysis scope without paid access. Independent implementation decisions do not certify Lark parity.

## Implemented and verified
| Area | Candidate status | Contract |
|---|---|---|
| MEM03 | partial_candidate | CSV template, strict preview, cancel, batch registration up to ten; export and batch offboarding still open. |
| MEM04 | partial_candidate | Manual and CSV batch registration plus approved invitation; exact source form and seat entitlement open. |
| MEM05 | implemented_candidate | Admin request, approve, reject, revoke, expiry, rotate, one-time recipient password setting, two-store recovery. Manual delivery; no mail or non-admin invitation. |
| MEM07 | partial_candidate | Private alias, work email and employee number; verified identity/contact changes and broader profile scope open. |
| MEM08 | partial_candidate | Start date, manager, dotted manager, workforce type, primary and secondary departments; direct-manager cycle protection. |
| MEM09 | implemented_candidate | Employee/department field definitions, text/number/date/choice, value validation, preserved disabled values, immutable target/type and existing options. |
| MEM10 | partial_candidate | Private staff records and custom values available only to authorized admin; broader policy engine and employee self-edit scope open. |
| ORG01 | partial_candidate | Department direct and subtree counts deduplicate secondary membership; reference deletion guarded. |
| ORG02 | implemented_candidate | Primary retained; up to 20 secondary departments; membership changes and directory/tree counts; duplicate/promotion safeguards. |
| ORG03 | implemented_candidate | Distinct policy groups, direct and subtree members, effective member counts, unique unit assignments and immutable unit types; group capacity rule. |
| PROD02 | partial_candidate | Organization default, maximum matching owner policy group, per-room override; server create/add enforcement. Moderator recall and message-specific exceptions remain open. |
| SEC04 | partial_candidate | Administrative audits for records, fields, group/unit changes, capacity and invitation actions; no raw private values or secrets. Full activity audit remains open. |
| I18N01 | implemented_candidate | All new admin screens and invitation recipient page in KR/EN/VI; browser tests passed. |

## Operational and security decisions
- v20 is an optional additive PostgreSQL migration for private staff records, secondary departments, typed fields, groups, units and capacity overrides. Primary department remains the existing source of truth; private fields are not returned to ordinary directory clients. Disabled fields retain values. No automatic department creation during CSV import.
- CSV import is a strict 1–10 record preview in the browser. Passwords are entered separately and not included in the CSV. Existing server registration revalidates all records and stages credentials before activation.
- Capacity rules apply the chat override first, otherwise the maximum applicable policy-group rule for its owner, otherwise the organization default. Limits remain within 2–100. Existing chat membership is preserved when limits are reduced.
- v21 adds pending/approved/rejected/revoked/consumed invitation records. Approved tokens expire after 24 hours, are stored only as SHA-256 hashes, are returned once on issue/rotate, and are consumed atomically with the domain account creation. No email delivery, external signup or payment integration. Recipient chooses password through /join. The approving administrator must still have account authority when redeemed.
- A failed domain commit preserves only disabled staged credentials; a retry of the same invitation can recover them. Failed activation returns review_required; administrator password repair updates registration status. Never allow a token to overwrite an unrelated local identity. Approval and request can be performed by the same authorized administrator; mandatory separation of duties not implemented.
- The invitation recipient link is manually delivered and must be protected in transit. Existing production relay behavior and external network access have not been tested.

## Final acceptance
All nine isolated suite runs passed. 34 unit tests; wave 1 nine integration groups; wave 2 eight; wave 3 seven; locale four; account lifecycle eight; admin/translation six; room workspace nine; legacy browser suite passed. All reported disposable database containers removed. No production migration, deployment, restart, Git commit or push.

## Remaining implementation
Custom delegated administrator roles and scope enforcement, broader member visibility rules, offboarding asset transfer and recovery, moderator recall and message exceptions, meeting administration/recording policy, terminal/file/security/retention/resource/usage reports, directory synchronization and outstanding product adoption decisions. Do not claim all 87 obligations are implemented.

## Release gate
Before production release, stage a fresh candidate; verify PostgreSQL and identity SQLite backup/restore; apply v19, v20, v21 in order in a protected release workflow; validate existing identities, defaults, policies, invitation relay and rollback. Do not roll back by dropping new tables or silently disabling active security rules.

## Evidence
[private evidence directory]/development-v026-admin-wave3/implementation-progress.json
[private evidence directory]/development-v026-admin-wave2/tests/
[private evidence directory]/development-v026-admin-wave3/tests/
