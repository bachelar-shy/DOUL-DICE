# Worker 2, beta.3 increments 4-8 handoff
Baseline: 13f912637be77c5c8c73ca57a21fe3e771dd679a (integration/web-beta).
Scope: module-owned implementation, isolated synthetic PostgreSQL and Chrome validation, no production mail, provider calls, production migration, main merge, shared host edits or deployment.
Status: all five planned development/verification stages were processed continuously; bounded supported features are implemented, not every original feature or equivalence criterion. Lead owns merged integration/production approval.

## Implementation
- Following-series split at a non-first nominal occurrence, owner/organizer only, explicit consent, exact revisions, immutable lineage and old boundary. Exact dates/time preserved; new series guests start pending. Reject future exception, attendance, reminder or check-in history, linked records, resource reservations/requests and other cases that cannot safely migrate. No unrestricted split or new guest limited to one occurrence.
- Internal named-recipient one-to-one booking offer: weekday windows, duration, timezone, expiry and revision, propose/reject/cancel/owner-confirmed private native event. No public booking, implicit full free/busy, automatic resource reservation or calendar grant. Acceptance checks the owner's chosen calendar for busy conflicts; other calendars are not assumed complete. Local midnight supported via API; DST discontinuity rejected. Basic UI supports common hours on selected weekdays.
- Expiring booking check-in challenge: current booking/event revision and same authenticated actor, resource permission, DB clock <=5 min, single use, transactional replay. Code shown and explicitly redeemed; not QR generation, physical scanner, kiosk or administrator QR-enabled booking. Existing direct and attendee check-ins remain distinct.
- Calendar/Mail/Meetings native references from preceding increments remain; actual calendar Messenger typed card, independent document ACL/provider, physical QR, one-occurrence-only invite and full original UI/runtime remain open. No fictitious document grants or room attendance.

## Lead migration order and APIs
After previously accepted Calendar migrations including calendar-attendee-lifecycle-v2, calendar-event-references-v1 and resource/recurrence/occurrence migrations:
1. calendar-series-splits-v1.sql
2. calendar-booking-offers-v1.sql
3. calendar-checkin-challenges-v1.sql
Mount the existing authenticated Calendar router, preserve operation IDs and no-store. POST /calendar/events/:id/recurrence/split; GET/POST /calendar/booking-offers; POST /calendar/booking-offers/:id/proposals; POST /calendar/booking-proposals/:id/accept or /resolve; POST /calendar/bookings/:id/check-in-challenge; POST /calendar/bookings/:id/check-in with optional challengeId. Use existing directory and native event ACL. Re-run full merged schema and runtime role checks before deployment.

## Evidence
153/153 npm unit tests. 52 PASS groups in postgres-calendar-v1.mjs, I01-I37 and I-W2-01..15, including browser. New I-W2-11/12 split and Chrome, I-W2-13/14 offers and Chrome, I-W2-15 challenge. Last test reached CALENDAR_FIXTURE_OK. Unit boundary tests additionally cover weekly split, local midnight and DST. Tests use isolated synthetic DB. The first challenge assertion compared host vs DB clock and was corrected to DB-issued timestamps; final suite passed. Original raster pair is unavailable; no full reference UI/UX acceptance.
