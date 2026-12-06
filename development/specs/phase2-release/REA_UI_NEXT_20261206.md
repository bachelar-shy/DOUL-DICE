# REA UI continuation: phase card, mail controls, initial recurrence

Production remains v0.2.5. Development branch feature/projects-monograph-intake.
This cycle does not certify vendor parity and does not deploy or push.

## Verified candidate changes
- PRJ-G07: finance editor expands in the selected phase card, uses explicit
  fixed/hourly choices and shows the computed allocation percentage. Cancel
  leaves saved data unchanged; over-allocation is rejected by the existing
  atomic fee/budget endpoint; a valid allocation persists. Other fee tabs
  are temporarily disabled while editing. Phase name and dates remain
  editable in the separate canonical plan editor; no new duplicate ledger.
  Original source: 113-phase-edit-form and 116-hourly-phase-form. Candidate
  capture also shows a previous error retained while correcting the amount;
  this should be refined. Full original phase/role/team editing parity open.
- MAIL-G01: compact 27px reader controls (32px in narrow layout), independent
  SVG glyphs, translated accessible names and titles, star state, keyboard
  move-menu open/close and focus return. Original AX geometry has 24-26px
  buttons; icon meanings/order not fully established. Existing authorized
  actions retained; no new vendor equivalence claim.
- CAL-G07: actual authenticated Lark blank event editor observed at 960x680.
  Repeat selector opened, showing no repeat, daily, weekly weekday, monthly
  ordinal weekday, monthly date, yearly date, weekdays, custom. Editor closed
  without save; no vendor data changed. DICE now creates a finite repeat rule
  in the same initial event form and same transaction as event, version,
  history and operation receipt. Existing recurrence insertion is reused.
  Invalid rule rolls back event creation; concurrent replay creates one
  event. Personal reminder and repeat combination is explicitly excluded.
  Monthly ordinal weekday, unbounded series and weekday series starting on a
  weekend are not supported; not source-equivalent. Custom supports the
  existing finite daily/weekly/monthly/yearly interval and end condition.
  Candidate modal differs from vendor separate window, and scrolling is
  required for lower fields at 653px height.

## Tests
- npm test: 180 pass, 0 fail.
- Calendar disposable PostgreSQL/browser suite: 53 PASS lines, terminal
  CALENDAR_FIXTURE_OK. Initial recurring event test covers rollback, replay,
  access and immutable history.
- Final host integrated PostgreSQL/browser fixture: 44 grouped checks,
  terminal passed:true, including INLINE_PHASE, MAIL_COMPACT_TOOLBAR,
  CAL_INITIAL_REPEAT, PERFORMANCE_BROWSER.
- All candidate data are synthetic; production health checked read-only.
  Counts overlap and are not added to estimate independent coverage.
- Earlier Projects and Admin changes preserved; no new Messenger, Contacts,
  Tasks or Meetings UI changes this cycle.

## Remaining gate
Strict original parity gate exits 2: 218 open states, 2 entitlement-blocked
components. No source writes or unapproved paid access. New observations
and candidate-only tests are not paired equivalent-data verification.
The original 114 evidence file hashes rechecked. No operating data,
permissions, release version or main/worker branches changed.

## Evidence
Private artifacts under .data/rea-ux-next: lark-create-live.json,
lark-create-crop.jpg, lark-repeat-full-menu.jpg, captures-repeat/,
candidate-review.jpg, host-repeat.log, calendar-db-browser.log, unit.log,
release-gate.json. The source crop excludes identity/attendee content;
raw source screenshot remains private on Mac mini.
