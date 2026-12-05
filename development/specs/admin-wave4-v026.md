# DICE administrator governance — v0.0.26

## Scope
This bounded implementation follows the 87-obligation analysis baseline. Commercial capabilities are not excluded from research because of price. Source-equivalent behavior and full completion of the 87 obligations are not certified.

| Area | Status | Implemented / remaining scope |
|---|---|---|
| ROLE01 | partial_verified_deployed | Custom department-scoped read/job-title permissions and parent-subset delegation with live checks; other resource/action scopes and exact source wizard remain open. |
| MEM10 | partial_verified_deployed | Global directory bio/title/avatar visibility, self-edit allow flags and prior private staff fields; targeted visibility precedence and all discovery surfaces remain open. |
| SEC01 | partial_verified_deployed | Global maximum session age enforced at request and long-poll completion; device-specific priority and MFA remain open. |
| SEC02 | partial_verified_deployed | Scoped administrative directory and permission evaluator, global profile visibility; external communication and scoped discovery policy remain open. |
| SEC03 | partial_verified_deployed | New attachment allow/deny, extension and size policy, read/preview/forward enforcement. Malware scanner and full file-security parity remain open. |
| SEC04 | partial_verified_deployed | Role, scoped-job, governance, room-rule and moderator recall audit entries; full activity export and reporting remain open. |
| SEC05 | preview_verified_deployed | Retention dry run gives cutoff, affected message count and stored attachment bytes; no automatic deletion or legal-hold management. |
| PROD02 | partial_verified_deployed | Organization and room edit/recall gates, two-level moderator recall and live action permission, plus prior capacity policy. Public group discovery and special type rules remain open. |
| PROD03 | partial_verified_deployed | Super-admin meeting/recording operational metadata only, recording request/start policy preserves consent; AI notes lifecycle, scoped historical data, connectors and actual recording worker remain open. |
| RES01 | partial_verified_deployed | PostgreSQL attachment byte accounting and transaction-level upload limit; recording archive capacity/quotas separate. |
| REP01 | partial_verified_deployed | Aggregate daily message activity, attachment and recording totals, administration audit count. Full source reports remain open. |
| I18N01 | verified_deployed | Six new administrator pages in Korean, English and Vietnamese, with browser tests. Full original localization parity not claimed. |

## Decisions and safeguards
- Custom roles grant only directory.read, employee.job.write and delegate, evaluated against current primary department and descendant scope. Built-in administrators remain separate and protected. A child role cannot exceed its parent. Department moves and assignment removal re-evaluate access; no custom grant applies to general account lifecycle endpoints.
- Global profile presentation and self-edit policy does not hide identities needed by existing chat membership. Private HR fields are not included in ordinary directory. A department/unit-specific visibility engine and field-level cross-surface privacy remain separate work.
- Moderator recall requires room owner or eligible room administrator plus explicit global and room permission. Organization-wide deny and time limits prevail; administrator may not moderate the owner or another administrator. Server audit records metadata, not message text.
- Recording settings govern new requests and starts, not existing recording access or participant consent. Meeting inventory omits titles, users, storage paths, file hashes and recording links. Existing media Egress remains disabled.
- Attachment storage policy uses atomic database accounting on both attachment tables, including forwarded copies. Existing data is preserved when a limit decreases. Extension denial is not malware scanning. Recording files on separate storage are not part of the message attachment quota.
- Global session age uses existing pilot session issue/expiry semantics; expired tokens are revoked rather than reactivated when a limit increases. This is not device-specific authentication or MFA.
- Retention is preview-only. There is no production automatic deletion, billing, subscription purchase, external connector installation or directory synchronization.

## Verification
- New governance integration: 10 groups, two isolated listeners, scoped permissions and concurrent quota tests, three locales and an actual delegated-admin UI write.
- 34 unit tests; wave 1 (9), wave 2 (8), wave 3 (7), locale (4), account lifecycle (8), admin/translation (6), room workspace (9), session admin (6), native LiveKit meeting regression (39); legacy browser management also passed. The earlier locale-dependent session test failure was corrected by setting a deterministic browser locale.
- Production paired backup restored in an isolated PostgreSQL container. Four additive migrations were rehearsed twice with existing row counts preserved. Runtime grants verified with a synthetic rolled-back write.
- v19 through v22 applied atomically to production with service quiesced; 60 pre-existing PostgreSQL table digests and the SQLite identity digest unchanged during migration. 25 runtime files verified, five served asset digests and five anonymous denial checks passed. Loopback and existing HTTPS endpoint returned healthy v0.0.26.
- New governance defaults preserve existing access and message behavior; no real employee, invitation or restrictive policy record was created during verification. No new installer builds or real external-device acceptance in this release.

## Remaining scope
Mandatory follow-up: finer role actions/resource scopes; department/unit/field-specific visibility and effective permission checks across all client surfaces; self-service identity verification and MFA; directory sync; offboarding asset transfer; public group discovery and room-type exceptions; actual recording worker, note ownership and quota; content scanning, retention execution and legal holds; storage archive limits; advanced usage reports. Subscription, billing and external product adoption are independent scope decisions. Preserve all original obligations and evidence; do not mark them complete on the basis of this limited release.

## Release governance
Deployment verification and backup/rollback manifests remain in protected local storage. Never downgrade to an older server if new governance rules or registrations would be lost. The runtime recording archive and private credentials remain in local configuration, not Git.
