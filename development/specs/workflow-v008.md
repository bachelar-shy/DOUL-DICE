# Workflow iteration v0.0.8
Authority: official Lark/Feishu documentation plus earlier native observations and installed-artifact candidate traces. This implementation is independent and is not a claim of complete Lark parity.

- Independent adjustable filter column: full, icon-only and hidden; hover access when hidden; popup on narrow/mobile widths. Collapse automatically when insufficient width without altering saved preference. Per-account browser preferences, built-in categories, drag or keyboard reorder, toggle visible built-in categories. All category always retained. Custom labels and Done/flag state are not implemented in this iteration.
- Filter show/hide modifier+G; filter traversal modifier+Up/Down; unread traversal modifier+Shift+Up/Down. No overriding active dialog and IME composition. Keyboard support uses platform modifier; configurable global shortcut mapping not implemented.
- Message alignment: default left, optional split. Exact local date/time via bubble tooltip. Account-specific browser preferences; no server sync.
- Entry positioning: default previous position / first incoming unread; latest option. Persist one visible message anchor (message identifier and scroll offset, not message content) per room, capped to 100. Restore after history loads. Do not acknowledge entire room before reaching end. Current read cursor advances at visible end only, not per individually viewed message; exact original read receipt rules not certified.
- Send key: desktop Enter versus modifier+Enter, IME guard; both main and thread composer. Mobile uses explicit Send button.
- No database schema changes. Server/auth transport remain independent. Prior releases' versioned assets remain readable for loaded pages. Deployment requires regression and visual QA.
