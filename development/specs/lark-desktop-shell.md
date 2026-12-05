# Lark desktop behavior evidence and dice verification

## Correction to the initial interpretation

A single window snapshot does not establish an application's layout rules. The earlier conversion of one observed window into a `25.1vw` middle pane, fixed navigation widths, and exact coordinate acceptance tests was unsupported. Those values are withdrawn as Lark-derived requirements. Earlier dice test success at identical coordinates established only that dice reproduced the chosen snapshot; it did not establish that dice behaved like Lark.

Lark behavior must be observed under a defined starting state and an actual action: resize the window, adjust a divider, switch a section, open or dismiss a menu, and return to the starting state. Record the resulting behavior and any bounds or retained state. Keep unresolved behavior open rather than filling it in from appearance.

## Historical observations: limited scope

Observed 2026-12-02 on the installed LarkSuite macOS app. Captured bundle version: 143.0.7499.203. REA 7.0.0 native UI observations succeeded with a longer deadline. Evidence:

- `ev_2c82ef349d516d2def79bdf128e6e643ba4c5971aee8f5f50c9358b351b9f383`
- `ev_c2b1a640d95433c2c51a2e76a82bbf6625d07ea262a45aa7723d75af37feb53c`

| Observed item | What the observation supports | What it does not establish |
| --- | --- | --- |
| One 1788 × 755 window; navigation 180 wide; middle group at x180, width 448; main group at x634, width 1148 | Positions and sizes in that captured state only | Fixed widths, proportional widths, minimum or maximum widths, resizing behavior |
| Menu rows 164 × 32 with 4 spacing in that state | Current menu density | A mandatory dice geometry or a universal Lark spacing rule |
| 16 radio buttons; Messenger selected | Outer navigation structure and current selected state | Visibility or selection persistence across resize, relaunch or account changes |
| Public labels Messenger, Contacts, Docs and Base | These entries appeared in the captured accessibility tree | Full inner behavior or dice support for Docs and Base |
| An accessibility splitter | A divider element exists | Whether and how it can be dragged, its bounds, collapse thresholds or saved width |
| Top-level groups and button positions | Outer structure exists | Profile/search meanings where labels were not available |

REA exposed 52 accessibility nodes without truncation; supplemental macOS accessibility geometry also exposed 52 elements. Middle and main content groups had no exposed descendants in that observation. A complete outer accessibility tree therefore did not mean complete observation of the application. Layout-only mosaics are insufficient evidence for chat rows, text, selection, menus or empty-state semantics.

Retained historical metadata:

- `.data/rea-evidence/lark-desktop-ax-redacted.json`
- `.data/rea-evidence/lark-desktop-geometry-redacted.json`

## Verified top-level navigation

REA scenario `ev_65f50e338fbfb96d01902a8ef15cce99c3d9af12182fbd4256e06148292b82db` clicked Contacts, waited one second, clicked Messenger, and waited one second. All four steps completed. The selected accessibility path changed from the Messenger radio button to Contacts and back; the final screenshot SHA-256 matched the initial screenshot.

This supports the observed top-level section switch and return in that session. It does not verify directory contents, contact search, starting a chat, message operations or state persistence across relaunch.

Local evidence: `.data/rea-evidence/lark-navigation-redacted/summary.json`.

## Behavior requiring direct observation

The following are observation questions, not accepted Lark requirements:

| Area | Experiment | Evidence needed |
| --- | --- | --- |
| Window resizing | Vary width and height from the same starting state, then restore | Which regions change, remain usable or collapse; actual application size constraints |
| Panel adjustment | Identify the live divider, adjust it in both directions, then restore | Which panel is affected, supported bounds, content response |
| State retention | Switch sections and return; compare with a controlled resize | Which selection, draft, scroll position and adjusted sizes remain |
| Menus and composer | Inspect available controls and open/dismiss menus without sending to others | Trigger, visible choices, dismissal behavior and keyboard focus |
| Message actions | Use an authorized controlled conversation when needed | Actual reply/edit/forward paths and confirmation rules |
| Mobile | Observe the installed app in an identified state | Navigation and interaction behavior on the device, independently of desktop |

## dice checks: usability, not Lark parity

`tests/browser-layout.mjs` no longer accepts dice by matching the snapshot coordinates. It exercises five desktop viewport sizes and two mobile viewport sizes. It checks:

- Visible panels and essential controls remain inside the viewport, with no page overflow or panel overlap.
- Window resizing retains the selected conversation and an unsent draft.
- Messages and Contacts navigation shows the corresponding panel and updates the selected navigation state.
- Chat search receives focus, and dice's existing directory action opens the selected direct chat.
- Small-screen list/conversation switching works, and returning to a desktop size retains the conversation.

These are dice behavior checks. Contact-directory internals and mobile behavior remain provisional relative to Lark until direct observations support them. A passing browser test cannot substitute for an actual REA observation.

The existing UI's numeric styles remain implementation choices pending evidence-based revision; this document does not validate them as Lark rules. Brand, colors and copy remain dice decisions.
