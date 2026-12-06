# Original UI/UX comparison — 2026-12-06

Direct fresh Lark Calendar replay and exact-viewport authenticated candidate captures; archived Monograph and Lark admin/client evidence reviewed against cycle13 candidate. Original fixture data, localization and viewport are not universally matched. This is a difference audit, not a strict parity certificate.

41 components / 218 state dispositions: {'observed_difference': 40, 'partial_comparison': 47, 'source_or_joint_replay_missing': 90, 'candidate_matched_capture_missing': 31, 'entitlement_blocked': 10}.
Strict verified states: 0. No source contract state promoted without matching evidence. No production deployment or account changes.

## Component findings

| ID | Component | Direct comparison / remaining limitation |
|---|---|---|
| CAL-G01 | Application and calendar rail | Live AX comparison at all three exact viewport widths. Rail 180 and sidebar 276 equal; DICE sidebar begins at x186 rather than x180. At 1000 source retains 56px mode buttons; candidate contracts buttons and scrolls a minimum 112px day track. Narrow layout differs; preserve readable content. |
| CAL-G02 | Calendar mode control and date axes | Live source Day/Month/Week and actual candidate mode switch. Candidate selected flags and 1/42/7 grids confirmed. Month inherited timed-scroll and clipped early rows; correction is tested separately. Source and fixture records/locale differ. |
| CAL-G03 | Time grid, date header and scrolling | Live source date header day pitches 181–183px and start x513; candidate 180.4px and x519 at 1788. Time axis and pinned header present, scroll/content not identical. |
| CAL-G04 | Event block, color and overlap | Colored timed events observed on original and candidate. Source simultaneous event collision/decline transitions not captured; candidate dense detail is independent, not equivalent. |
| CAL-G05 | Event editor and availability pane | Archived original separate 960x680 editor; candidate modal with availability panel. Separate window versus embedded dialog, height/field order differ. Blank and cancel captured; source attendee edit and invalid/busy states not replayed. |
| CAL-G06 | Drag and resize | Candidate drag/resize/persistence verified; original equivalent gesture trace absent. No source mutation performed. |
| CAL-G07 | Repeating event workflow | Candidate recurrence create/finite/forever verified; source choice/scope and occurrences not replayed. |
| CAL-G08 | Rooms and scheduler visualization | Live original Rooms/Scheduler/return and candidate routes reproduced. Candidate empty authorized-room fixture differs from original resource layout; scheduler visual row layout and population differ. |
| PRJ-G01 | Two-level management navigation | Original 64/161 rails and dense portfolio. Candidate preserves two-level rail but adds DICE global top nav; detail/portfolio content structure differs. |
| PRJ-G02 | Project list identity, color and usage ring | Source compact project number chip, name, staffed status and ring. Candidate larger/wrapping row and finance-unknown ring, with DICE independent financial semantics. |
| PRJ-G03 | Gantt time scale and canvas | Original Days/Weeks with past hatch, highlighted today and denser header. Candidate fit-schedule/scale control, labels and grid spacing differ. |
| PRJ-G04 | Money Gantt phase bars and milestones | Source detail overview has phase list and schedule plus client/staffing/budget cards; candidate portfolio graphic is not the same view. Source visible historical phase bars and resize replay absent. |
| PRJ-G05 | Budget fee tabs and KPI band | Budget firm/consultant/direct tabs observed. Candidate tabs appear when declared fee plan exists; extra fee/authority notices and KPI placement differ. Consultant/direct tab detail not matched. |
| PRJ-G06 | Phase index and phase cards | Original Budget phase selector, phase index and card edit/delete/drag affordances; candidate phase index and expanded allocation exist but direct add/reorder/removal flow not equivalent. |
| PRJ-G07 | Inline phase editor | Source inline type/name/link/date/fixed-hourly controls; candidate fee-focused editor has separate scope and source/reason fields, date not inline editable in same layout. |
| PRJ-G08 | Assigned-team allocation editor | Original compact editable role rows and copy/drag handles. Candidate read view with separate edit and rate-date context; independent allocation model, not same rate formula. |
| PRJ-G09 | Cumulative Performance chart | Original fee/hours multi-month cumulative lines, planned completion and Exclude non-billable toggle. Candidate fee/hours work; approved plan curve/denominator not equivalent and non-billable filter not exposed. |
| PRJ-G10 | Staffing project cards and detail | Three-column source and candidate cards, colored project marker and active phase count. Candidate managed-project scope, card padding and search/filter controls differ; source/candidate datasets differ. |
| PRJ-G11 | Staffing time allocation visualization | Source continuous phase schedule and fee/hour cells, project budget/phase sidebar. Candidate weekly reservation table with explicit unknown and per-person hours; continuous visual timeline differs. |
| PRJ-G12 | Timesheet and activity columns | Source Activity column and Add overhead, export/suggestions. Candidate project-phase picker, allocated hours and weekly submit; Activity and Overhead missing in current timesheet surface. |
| PRJ-G13 | Utilization analytics chart | Original zero-data chart and organization report, period preset/filter; candidate own-project approved minutes and declared capacity denominator. Graph exists, organization scope/formula and filters differ. |
| PRJ-G14 | New project method selection | Original compact centered method dialog with Auto-generate from contract, Use template, Manual. Candidate wider dialog, review-contract rather than automatic extraction (intentionally honest). |
| PRJ-G15 | Project registration fields and setup handoff | Source manual form includes service and consultant fee. Candidate template fixture includes required code/contact/team, separates finance grant; field arrangement and step flow differ. |
| ADM-G01 | Mode switch, breadcrumbs, hierarchical menu | Archived actual original organization/product navigation and candidate authenticated admin. Mode/breadcrumb present; header/search placement differs. |
| ADM-G02 | Department tree and employee table | Exact 1920x847. Source tree [272,249,239,240], candidate [274,271.8,240,239.8]; source table x532,y289,w1356, candidate x526,y271.8,w1372; source row pitch 45, candidate heights 47.7/40.2/47.7. |
| ADM-G03 | List toolbar, filters and bulk selection | Source Status/All Members/Add Members controls versus candidate search and batch toolbar. Source full filter-option and sorting transitions absent. |
| ADM-G04 | Employee right drawer | Archived source drawer Basic/Job/Custom, previous/next and More; candidate same major workflow plus keyboard/focus. Exact anchor, width and data matched replay missing. |
| ADM-G05 | Employee registration and invitation form | Source registration/invite form entitlement restricted. DICE synthetic registration tests do not certify source form. |
| ADM-G06 | Batch import and field management | Archived original field settings/import evidence and candidate CSV preview/fields. Original import dry run not captured. |
| ADM-G07 | Administrator roles list | Original permission list observed with Create Role/Add Administrator. Candidate product settings baseline exists, latest exact role list capture unavailable. |
| ADM-G08 | Role editor and permission tree | Original role editor/assignment plan entitlement restricted. DICE permissions enforced separately. |
| ADM-G09 | Department/group hierarchy and policy forms | Original archived department detail/group tabs, candidate actual department/group/policy surfaces; no same-organization hierarchy or policy mutation replay. |
| MSG-G01 | Conversation layout and split panes | Source archived 700/900/1200 resize and pane drag; candidate fixture conversation shell and responsive regression. Latest exact paired width/drag screenshots unavailable. |
| MSG-G02 | Hover toolbar and message actions | Source original message-context/thread/attachment menu observations; candidate actual hover/reaction/files. Different message set; original reaction/read list replay and current thread/own-other match not established. |
| MSG-G03 | Composer, draft and creation flow | Source original draft roundtrip, format menu, global search and group form. Candidate functionality tests exist; current same-state paired captures not available. |
| CON-G01 | Directory tree and profile hover | Original organization expansion 5→0→5 and menu observations; candidate authorized directory and quick-profile hover fixture. Latest matching hierarchy and original profile-hover state not reproduced. |
| TASK-G01 | Task graphical views and editing | Source contract is research/manual evidence, not actual matched task board/list capture. Candidate actual list/subtask progress; original task list/add/drag/board replay missing. |
| MAIL-G01 | Folder/list/reader pane and responsive behavior | Archived original at exact widths: folder/list 240/340 (1788,1400), 200/270 (1000), same candidate. Original reader 1022/634/344, candidate 1016/628/338; original content starts y6, DICE header pushes reader to y78. |
| MAIL-G02 | Compose/editor and draft window | Original independent 778x700 compose. Candidate dialog with selection formatting/attachments; modal geometry and toolbar structure differ, same fields/actions not all matched. |
| MAIL-G03 | Mail-to-chat graphical card | Original card width 607/607/500/300/259 at 1788/1600/1400/1200/1000. Candidate authenticated H03 measured 607/607/497/412/212. Differences +112 at 1200, -47 at 1000; data/content differ, no exact card equivalence. |
| MTG-G01 | Meeting and call visual states | Source public/static/native research only, not matched live source call. Candidate isolated actual SFU and recording UI verified separately; original call/recording states not established. |

## Evidence

Private evidence: development/.data/rea-final-parity-20261206/comparison-ledger.json, source/, candidate/, pairs/, candidate-host.log. All 44 grouped candidate host checks passed before the targeted Calendar monthly-display correction. Source data kept local. Original source-match contract unchanged.

## Targeted correction

Calendar monthly mode scroll carryover and unbounded dense cells corrected. Actual isolated PostgreSQL/Chrome Calendar suite passed including CAL_MONTH_PARITY; 6 dense records remain accessible. The 44-group host test was run before this correction, not after. Prior cycle13 archive is unchanged and must be regenerated for any promotion. No source-match state promoted.
