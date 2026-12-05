# DICE desktop UI/UX polish — 2026-12-05

Scope: development/ only; synthetic accounts and isolated SQLite fixtures. No operating database, deployed runtime, external access, or account changes. No mobile redesign or new feature scope.

## Verified findings and corrections
- Baseline: 12 existing browser suites passed. New checks reproduced two keyboard defects in each of EN/KR/VI (six failing scenarios): context-menu directional navigation and account-menu focus entry.
- Shared keyboard navigation skips disabled/hidden items and supports ArrowUp/Down, Home, End, Escape, and trigger focus restoration where implemented.
- Applied to message context, room context, account and create menus, composer tools, send options and translation options. Translation-menu boundary hit testing passed before and after; no speculative visual repositioning.
- Changed: apps/web/v018/{shell,navigation-ui,timeline,workspace-ui,composer-menu,translation-ui}.js; added tests/browser-ui-polish-v023.mjs and npm script test:browser:ui-polish.
- New browser checks: 24/24 passed (1440px EN light, 900px KR dark, 1200px VI light). Includes actual pointer hit tests for translated message menus and keyboard/focus behavior. Full existing browser suite: 37/37 passed after changes. API regression: 24/24 passed. Six changed JS files passed node --check.

## Evidence
development/.data/ui-final-20261205.8KIF2x/ contains before snapshots, baseline and post-fix logs, 37 individual browser status/log pairs, new test screenshots and API test log. The baseline source snapshot was compared to the changed files. Main has no initial commit; Git's tracked diff cannot prove completeness.

## Outstanding acceptance gates
Candidate-side regression is not original Lark parity. Existing original-observation ledger still contains open acceptance rows; no new authenticated Lark comparison or native physical interaction was performed. The above browser tests cover selected language/viewport/theme combinations, not their entire Cartesian product. Screenshots captured; not independently visually compared. Production deployment requires separate validation and is not part of this change.
