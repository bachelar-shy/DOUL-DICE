# Level 1 private standalone document candidate v1

A bounded candidate, not production document-management approval. No second project registry. Use existing DICE account IDs and nullable dice_tasks.projects UUID. Owner-only native document ACL AND current project membership; project administrator, project membership or organization administrator does not independently grant access. Archived project permits authorized historical reads, not writes. Revocation denies future reads. No public link, external share, file-system path, original-message import or implicit sharing.

Migration: infra/postgres/documents-schema-v1.sql, additive schema dice_documents, independent schema version 1. Requires existing core, Tasks registry and restricted dice_runtime role. Only explicit approved migration; no automatic migration. Document identity, owner, title and project association are immutable in this candidate. Each original byte sequence is a separate immutable numbered version with previous revision, SHA-256, size, filename, MIME label, note, actor, recorded time and retry fingerprint. The latest version reference is a deferred FK. Verify hash on byte retrieval. No technical approval inferred from registration or hash.

API (existing authenticated pilot session; optional documentService; /api/info documents_v1):
- GET /api/documents?limit=20&after=UUID: own metadata page. No hidden count.
- POST /api/documents: title, nullable project_id, request_id UUID, filename, mime, note, content_base64, optional sha256.
- GET /api/documents/:id: document metadata and all version metadata, no content.
- POST /api/documents/:id/versions: expected_revision and same file fields. Exactly one concurrent update at a given revision; repeat identical request returns receipt, altered repeat conflicts.
- GET /api/documents/:id/versions/:revision: explicit original bytes in base64 JSON and verified metadata, never executable inline HTML or arbitrary host path.
- No delete, transfer, move, sharing, public preview, auto-classification or retention enforcement. Server-owned actor; no caller-specified owner.

Candidate caps: 2 MiB per version, 32 versions/document, 100 documents/account, 64 MiB/account. These are provisional bounds, not a production storage policy. Serialize owner writes; immutable audit and byte rows; read locks keep document version metadata consistent. No raw contents in application audit/stream payloads. Migration owner and runtime privileges separate. Backup/restore must retain byte sequences and verify SHA-256.

Activation requires native project host, documents.enabled=true, documents.retentionApproved=true, migration readiness and lead approval. Existing live configuration unchanged. PostgreSQL bytea storage is prototype-only; production encryption/antivirus/content policy, owner departure/retention, project document-sharing rights, explicit typed Tasks/Projects version links, upload UX and large architectural file storage remain review gates. No user-facing document upload interface or complete document product claimed.
