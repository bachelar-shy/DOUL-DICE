# ADR: Project Common Shell and UI Unification (DICE-REA-P01)

- **Status**: Accepted for isolated test rollout (independent architecture and code QA approved)
- **Date**: 2027-01-01
- **Task**: `DICE-REA-P01`
- **Baseline**: `a3c3a8b78e2baee65bc3dd392bce24dd71fd3ac2`
- **Owner**: Project Shell Unification Implementer
- **Reviewer**: Independent Neon High reviewer (distinct from implementer; 2027-01-01 review of 0adaacd0bed4752cbe6088e7f57aa1f8ece043b8)

## Context and Verified Source Evidence

1. **Verified DICE source anomalies (before change)**:
   - `development/apps/web/v018/phase2-host.css` (lines 70-96): `#app[data-nav=projects]:has(#phase2-workspace.execution-monograph)` overrode the desktop grid to move DICE's common vertical global navigation rail (`.rail`, 180px left column) into a 48px horizontal top bar, hid `#nav-divider`, and removed `#phase2-main` framing. No other DICE module (Messages, Contacts, Tasks, Calendar, Mail, Workplace) moved the global rail.
   - `development/apps/web/v018/navigation.css` (line 171): hid `.app-shortcuts` exclusively in Projects mode because the horizontal top bar lacked vertical room.
   - `development/apps/web/project-execution/workspace.css` (lines 249-260, 349): hardcoded dark-navy Monograph-derived palette variables (`--mono-nav:#172333`, `--mono-side:#374352`, `--mono-nav-text:#eef2f7`, `--mono-nav-active:#566374`, `#344254`, `#79a9fa`, `#ffffff16`, `#c2cde0`) for `.mono-area-rail` and `.execution-sidebar`, ignoring DICE's semantic light/dark theme tokens (`--nav`, `--feed-background`, `--list`, `--surface`, `--ink`, `--muted`, `--line`, `--hover`, `--selected`, `--accent`, `--accent-ink`).
2. **Owner requirement**:
   - Projects must be visually and behaviorally consistent with DICE's common shell, rather than copying Monograph dark branding or relocating DICE's global navigation rail.
   - Preserve Monograph domain workflows, project subnavigation, functional screens, permissions, financial math, data, actions, and mobile behavior.
3. **Evidence boundaries and limitations (NO Lark parity claim)**:
   - Monograph workflow structure references `development/specs/project-execution/MONOGRAPH_AUTHENTICATED_REA_20261206.md`.
   - Repository handoff `development/architecture/rea-handoffs/lark-desktop-20261211.md` covers **Windows x64 and macOS ARM64** packages only.
   - Boram's separate cloud Linux package `8.4.26` static proof is **not** in `lark-desktop-20261211.md`; it is an independent static observation only, not live runtime equivalence.
   - **Live authenticated Lark desktop/Projects runtime comparison is unverified.** This ADR and implementation do NOT claim exact Lark parity.

## Alternatives Considered

### Alternative A (Selected): Retain two-level project-specific internal navigation inside `#phase2-main` while restoring DICE's common vertical global rail and semantic theme tokens

- **Structure**:
  - Keep DICE's common vertical `.rail` (180px default, user-resizable via `#nav-divider`, collapsible via compact rail mode, with `.app-shortcuts` preserved) and `#phase2-main` aligned at the rail edge by mirroring `navigation.css` hidden-feed divider positioning (`--dice-nav-gap:0px` and `#nav-divider{width:6px;justify-self:start;transform:translateX(-100%);z-index:3}`, avoiding negative `margin-left` occlusion of `#nav-divider`).
  - Retain `.mono-area-rail` (64px desktop / 58px at `<=900px`) and `.execution-sidebar` (161px desktop / 145px at `<=900px`) inside `#phase2-workspace.execution-monograph`, styled exclusively with DICE semantic light/dark tokens (`--feed-background`/`--soft`, `--list`/`--surface`, `--line`, `--hover`, `--selected`, `--accent`, `--accent-ink`, `--ink`, `--muted`), DICE 6px radii, 56px header rhythm, and inset keyboard focus outlines (`outline:2px solid var(--accent); outline-offset:-2px`).
- **Measured width / height trade-offs**:
  - Desktop `1363x936`: `180px` rail + `64px` area rail + `161px` sidebar + `6px` right margin = `952px` usable `.execution-main` width (exceeding Calendar's `907px` and Mail's `603px` reader) and `+48px` additional vertical height (`924px` vs `888px`). In compact rail mode (`48px`), usable main width increases to `1084px`.
  - Wide `1600x1000`: `1189px` usable `.execution-main` width.
  - Narrow desktop `900x800`: `156px` rail + `58px` area rail + `145px` sidebar + `6px` right margin = `535px` usable `.execution-main` width; tables/grids scroll inside their own wrappers without viewport overflow.
  - Mobile `390x844` (`<=680px` / `<=650px`): global `.rail` hidden, `.execution-monograph` stacks vertically with horizontal scrollable `.mono-area-rail` — existing mobile behavior preserved unchanged.
- **Reversibility and risk**:
  - Smallest, CSS-only change (`phase2-host.css`, `navigation.css`, `project-execution/workspace.css`).
  - Zero JS DOM restructuring; zero impact on backend state, permissions, financial math, or existing test selectors.

### Alternative B (Rejected): Collapse secondary project navigation into a single project sidebar or top tabs

- **Trade-offs**:
  - Saves `64px` horizontal width on desktop, but breaks Monograph's two-level area -> subview domain navigation model, requires DOM/state/focus refactoring in `workspace.js`, `monograph-shell.js`, and `mobile/meetings-projects.css`, and introduces high regression risk across existing project execution workflows and tests.

## Acceptance Criteria and Rollback

1. **Global navigation consistency**: Switching between Messages, Calendar, Mail, and Projects keeps `.rail` in the left vertical column (`x=0`, `y=0`, full viewport height on desktop `>=681px`), keeps `#nav-divider` and `.app-shortcuts` visible, and positions `#phase2-main` to the right of `.rail` with no horizontal viewport overflow.
2. **Theme and interaction consistency**: `.mono-area-rail`, `.execution-sidebar`, `.mono-nav-group`, and `.execution-main` respond to `:root` (light) and `:root[data-theme=dark]` (dark) semantic tokens, with no fixed dark `#172333`/`#374352`/`#344254`/`#566374` nav overrides, distinct `[aria-pressed=true]` active state, and visible `:focus-visible` keyboard focus rings (`outline-offset:-2px`).
3. **Preserved functionality**: All 60 baseline unit tests (`navigation-v018`, `project-rea-workflows`, `project-reconciliation`, `project-staffing-sticky-geometry`, `project-remaining-nonpolicy`) plus new targeted regression tests pass; browser verification across `1363x936`, wide (`1600x1000`), narrow desktop (`900x800`), mobile (`390x844`), light/dark themes, and KO/VI/EN locales confirms zero horizontal document overflow and intact navigation/focus.
4. **Rollback**: Revert the CSS rules in `phase2-host.css`, `navigation.css`, and `project-execution/workspace.css` cleanly in a single commit without schema, data, or API migration.

## Independent review and integrated verification

Independent Neon High code/architecture review approved the corrected candidate on 2027-01-01: 71/71 focused tests, eight browser cases, independent eight-state divider hit test; prior divider occlusion resolved. Host integration of P01 and M02 passed 578/578 tests and eight actual synthetic browser suites. Review sandbox could not read outer Git metadata or bind loopback; host verified exact commit and actual local browser tests. This is not deployment approval or original Lark equivalence. Test server deployment/runtime checks and original real-device comparisons remain outstanding.
