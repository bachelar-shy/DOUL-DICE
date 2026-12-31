# Signed local UI update experiment — 2026-12-15

Scope: second bounded research batch under proposed ADR-006. The product installer and production web source are unchanged. This is NOT a production asset updater or an accepted desktop architecture.

## Implemented

- A signed manifest binds the synthetic origin, release version, API contract, validity interval, monotonically increasing sequence, and a build digest derived from exact static route/MIME/size/content-hash descriptors.
- Node produces ECDSA P-256/SHA-256 IEEE P1363 test signatures; .NET verifies the exact signed payload against the pinned fixture SPKI key. The generated private key exists only inside the test process. This is a portable research signature format; no decision to change the existing Ed25519 product release signature has been made.
- A portable content-addressed store fetches only missing or damaged objects; identical bytes shared by two routes are downloaded once. It stages and verifies every required object before replacing the active signed manifest in the same directory. A failed/interrupted candidate never becomes active. The selected UI is returned as one checked in-memory snapshot, not a mixture of generations.
- With no compatible independently supplied server observation, a version/build/origin/contract mismatch, expired signature, corrupt manifest or damaged object, select remote fallback rather than executing incompatible UI. A corrupt existing pointer cannot be silently overwritten.
- Browser experiment compares remote network delivery with static-only interception under one synthetic HTTP origin, with the same UI and dynamic API remaining on the loopback server. It demonstrates relative API request and per-tab sessionStorage compatibility across reload, synthetic bearer authorization, rejection without a bearer, and isolation from a separate origin.

## Context7 sources

- .NET: /websites/learn_microsoft_en-us_dotnet (ECDsa, ImportSubjectPublicKeyInfo, VerifyData, DSASignatureFormat; File.Move overwrite and Flush). The index supplied current docs rather than exact .NET 8; actual .NET 8 compilation and portable tests passed.
- Node.js: /nodejs/node, v26.9.0 indexed documentation (crypto.sign, IEEE P1363, generateKeyPairSync, SPKI export); Mac runtime v26.11.0.
- Playwright: /microsoft/playwright (BrowserContext.route, fulfill/continue, context isolation). Routing disables HTTP cache in both arms.
- Existing Microsoft WebView2 local-content/security references in the prior fixture README remain applicable.

## Evidence

Private directory: herdr-command/evidence/windows-hybrid-p1-20261215.B4v2em.
- signed-update-checks.log: 35/35 passed, including invalid signatures, unrelated key, build digest/origin/route mismatches, sequence/version rollback, interrupted activation, corrupt/oversized object, repair and fallback.
- regression.log: 18/18 Node checks and 22/22 local bundle parser checks passed.
- cross-build.log: Windows x64 PE32+ GUI cross-build succeeded; DLL SHA-256 e3238881105b5f487cb7ee2733077828826c8b3b66deaaec1d057719d0069fc6. Signed-update store is compiled as a fixture component but is not connected to the GUI startup or live network.
- 77 static routes represent 75 unique objects and 1,704,873 initial content bytes. Synthetic update changes one object (47,135 bytes; 2.765% of initial content, about 97.2% less content transfer). This excludes manifest/protocol overhead and does not predict future releases.
- origin-benchmark.json: macOS Chromium, one browser process, 10 fresh contexts and 10 reloads for each arm, alternating order, no HTTP cache in either arm.

| Document startup measurement | Remote p50 / p95 ms | Local p50 / p95 ms |
|---|---:|---:|
| Fresh context | 51.99 / 164.14 | 53.68 / 82.93 |
| Reload | 35.67 / 50.59 | 37.50 / 56.60 |

Each measured bootstrap loaded 871,947 static bytes. In the remote arm they passed through loopback HTTP; in the local arm they came from the same verified-hash fixture bytes via browser routing, with zero static bytes from the server. The synthetic API continued to use the server in both arms. No actual WebView2 cold process startup or Windows performance measurements were made. The local p50/reload results do not establish a speed improvement. The native prototype is not equivalent in scope and is not ranked.

## Explicit blockers and limitations

- The store is a controlled fixture with an injected server observation, not a TLS/authenticated production server proof. Current GUI uses the prior isolated bundle path, not the signed store. Do not enable interception at a production origin.
- No real signed installer or production key. Release-pinned origin/build negotiation, key rotation, independent trusted high-water state after active-pointer deletion/replacement, filesystem ACLs, adversarial path/reparse-point races, cache retention/quota, power-loss and Windows-specific locking/rename semantics need design and testing. The same-directory replacement is tested by failure injection before switching, not by a Windows power-loss test.
- Real DICE authentication, token renewal/revocation, complete modules including media, multiple windows, long-run memory/CPU, network outage and the real Windows control-vs-candidate benchmark remain open. Do not infer these from browser mocks or cross-compilation.
- The independent reviewer must assess source, security assumptions, fixture/evidence boundaries and remaining tests. ADR-006 and release remain blocked; no deploy/merge/push.
