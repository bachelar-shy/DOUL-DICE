# dice v0.0.13 - translation result visibility repair

User-reported defect: after Translating... the result disappears.
Reproduced in the old UI with a Korean message and Korean target. The old renderer hid the entire result box when unchanged=true. Actual local model also returned the original Korean text when asked to translate Korean to Korean.

Changes:
- Explicit manual translation always displays a terminal result, including unchanged output, same-language notice and provider errors.
- Per-message target language control and retry; target selection does not change the user's global translation preference. Explicit retry bypasses cache, and unchanged results are not cached.
- Draft translation dialog offers target-language selection, retry and status. Applying unchanged output is disabled.
- Stale responses are discarded on room/revision/selection changes. Automatic same-language results remain suppressed to avoid clutter; a subsequent manual request promotes the result into a visible outcome.
- Versioned v013 assets; schema remains 10. No external provider, no production rollout.

Verification:
- Isolated old-browser defect reproduced.
- New deterministic browser test passed: same-language notice, unchanged output with unknown source, language selection, retry, error display, original toggle and draft.
- Actual local-model browser test passed: Korean same-language notice and Korean-to-Vietnamese message result.
- Existing 13 API tests and 14 browser scenarios logged successful individual results in .data/parallel-check.ERrayc. The running shell harness itself exited 2 after its file was edited during execution; the revised harness passes sh -n, and new browser translation scenario passed separately.
- Backup .data/pre-v013-1796211378446.sqlite; schema10, seven existing messages retained, integrity ok and zero foreign-key violations. Private HTTPS preview deployed v0.0.13, sampled assets HTTP 200; live synthetic draft verified same-language notice and Vietnamese result. No live chat messages sent.
- Full translation quality, automatic translation coverage, mobile original parity and production readiness remain open. No commit/push.
