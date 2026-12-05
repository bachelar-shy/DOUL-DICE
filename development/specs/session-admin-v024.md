# Session administration for the PostgreSQL password pilot

The administrator console exposes session administration to PostgreSQL IT administrators and super administrators in the migrated password pilot. The existing SQLite identity database remains the authority for password credentials and sessions. Synthetic PostgreSQL fixture routes continue to return 501 for identity administration.

- `GET /api/admin/sessions` returns account summaries. With `user_id` it returns active session IDs, expiry, and current-session status.
- `POST /api/admin/sessions` accepts `{action:"revoke",id,session_id}` for one session or `{action:"revoke-all",id}` for all current active sessions of another account.
- IT administrators can manage ordinary members and their own other sessions. Super administrators can manage other administrator sessions. The current session uses normal sign-out and bulk administration cannot sign out one's own account.
- Handles are domain-separated hashes of random-token storage hashes. Responses and audit entries omit password material, bearer tokens, storage hashes, and device/network metadata.
- PostgreSQL serializes the authorization check with administrative role changes. SQLite deletes the selected session(s) and writes the redacted identity audit entry in one transaction. The action does not write PostgreSQL data and will not retry a completed SQLite transaction. The audit page merges identity and PostgreSQL domain records ordered by time. A connection interruption after completion can leave a request outcome unconfirmed; refresh the session inventory to reconcile it.
- A revoked token is rejected on the next backend authentication check. The messenger returns to sign-in after detecting that 401. Existing in-flight actions that passed authentication before revocation are not cancelled.
- There is no schema change. The console cannot identify physical devices, revoke sessions based on device trust, or create/reset/disable pilot accounts through this feature.

Focused evidence is in `development/[private evidence directory]/session-admin.json`. The isolated test uses synthetic accounts, real PostgreSQL, a temporary SQLite identity store and Chromium. It verifies capability restrictions, cross-listener revocation, current session protection, injected audit failure rollback, combined audit, and the operator and member browser flow.
