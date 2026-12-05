# DICE search and panel keyboard follow-up

Scope is the DICE development browser against isolated synthetic fixtures. Existing recorded Lark macOS focus/draft evidence was consulted from `../analysis/dice-desktop-analysis-closure-20261203.md` and `../.data/rea-evidence/continuation-fg-20261205.Aewjnq/continuation-fg-summary.json`. The panel controls retain DICE’s design. No original product test was conducted in this iteration.

## Corrections

- Room search and chat detail controls identify their panels. Search focuses the input, details focuses its close control, and keyboard Escape or explicit close returns focus to the opener. Escape is ignored during composition and while a modal dialog is active.
- Opening a room or global search message places keyboard focus on the selected timeline entry after it resolves. If the user has already moved focus during the asynchronous jump, the pending result does not steal it.
- Settings reached through the account menu returns focus to the visible account trigger. Its former origin was a button inside a closed popover.

## Evidence

- Baseline reproduction: 12 failures across the four original checks in EN (1440px light), KO (900px dark), and VI (1200px light). After the correction, the expanded browser scenario passed 15 checks including global search result focus and unsent draft retention.
- Existing UI polish passed 24 checks. Browser search shortcuts, features, group administration, group history, and internal links also passed.
- The existing Chromium native search test uses a distinct popup. A complete Escape press could send keyup after keydown destroyed the popup. The test now dispatches keydown and waits for the observed popup close, while still asserting focus, draft, caret and selection behavior. The diagnostic passed three consecutive attempts. This is the browser popup emulation, independent of native WebKit input or OS behavior.
- Evidence logs and the pre-change panel source: `development/.data/panel-focus-v024/`. Run the focused check with `node tests/browser-panel-focus-v024.mjs` and the same `DICE_PLAYWRIGHT_PATH` and `DICE_CHROME_PATH` variables as the existing browser tests.

Remaining validation covers native physical input, multi-monitor behavior, visual parity, and untested combinations of language, viewport and theme.
