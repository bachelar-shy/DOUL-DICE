# Worker 2 Calendar handoff — beta.3

Baseline: 13f912637be77c5c8c73ca57a21fe3e771dd679a. Existing feature branch fast-forwarded; no shared host or live environment writes.

## Changes
- Module-owned mountCalendarSettings(root,{api,locale,initialOptions,onSaved,isActive}) in calendar-ui.js. Account persistence is GET/PATCH /calendar/view-preferences; revision CAS and legacy writes preserve display_options. Use existing authenticated host API adapter (including operation IDs).
- Add calendar-view-options-v2.sql after calendar-preferences-transfer-v1.sql; existing rows have NULL display_options. No automatic overwrite of legacy browser settings. Host passes legacy initialOptions until explicit account save, then account options win. Migration is additive, not applied to the live database.
- Settings: week start, duration, display style, past-event dimming, working hours, ISO week numbers, secondary zone offset at selected date, personal default timed alert. Secondary zone is not a full extra time axis. New event can explicitly opt out. Existing events unchanged. No default all-day/recurring alerts or OS/external delivery.
- Invitations overlay in existing Calendar list/search routes using invitationMode=off/include/only. Does not broaden independent calendar grants. RSVP and excluded occurrence permissions rechecked; excluded occurrence with independent busy grant returns busy only, no details.
- Keep existing beta.3 geometry and main shell. New settings panel must be mounted by the integration owner inside shared settings, not a parallel shell.

## Lead integration contract
Replace only shared Calendar settings section implementation with dynamic import of mountCalendarSettings and pass the existing common api, locale, current legacy view options, a generation-safe isActive predicate (including actor identity), and onSaved forwarding the whole returned preferences to mounted.applyPreferences. Preserve legacy browser values until successful save. Ensure theme and shared CSS remain in owner scope. Review existing common role membership and apply only the additive migration to an isolated integration database first.

## Verification
40 isolated PostgreSQL/Chrome groups (I01–I37 plus I-W2-01/02/03). New IDs intentionally avoid existing integrated I38/I39 relation checks. Baseline npm test: 149 pass. Candidate capture stored locally .data/worker2-beta3-captures/calendar-settings-applied.png (1500x850). All synthetic, not original visual parity. Dense simultaneous event layout, full attendee availability (selected calendars are not full attendee availability), original popup layout, complete recurring/default alert behavior, external calendar sync and same-condition reference screenshots remain open.
