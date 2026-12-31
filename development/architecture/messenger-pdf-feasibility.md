# PC Messenger PDF implementation | 2026-12-17

Baseline 763e191f4334fd5d6a5f3d92f250a92a07a3e14d, DICE 0.9.10. Scoped implementation in this worktree. Independent QA and owner release remain pending. This records implementation and test status, not Lark equivalence or production readiness.

## Implementation

The official pdfjs-dist 6.5.438 archive at development/.data/pdf-artifacts/pdfjs-dist-6.5.438.tgz matched the approved SHA-512 SRI. The archive was read without network access or package installation. Only the generic module, worker, required CMaps, standard fonts, image decoder wasm and upstream license notices were extracted under apps/web/v018/pdfjs. QuickJS wasm and the npm archive are not part of the application assets.

PC Messenger uses the existing authenticated message attachment route and selected part. It renders locally into canvases. PDF annotations and XFA are disabled and dynamic evaluation is disabled. Input is bounded at 5 MB, pages at 20, each canvas at 2 megapixels and aggregate canvas pixels at 12 megapixels. Unsupported or invalid PDFs retain a download fallback. Closing, room switches, recalled messages and a sharing policy refresh terminate the PDF.js loading task and clear canvases. Existing attachment authorization, recall and share-policy enforcement remain in the service contract. Existing CSP is unchanged. PDF.js assets are served from a same-origin, allowlisted static route.

## Verification

`node --test tests/messenger-pdf.test.mjs` passes two tests with in-memory SQLite and the actual HTTP handler, plus the filename handler with DOM doubles. It checks selected parts, asset route, CSP, authentication, private-room denial, sharing restrictions, recall, fallback, close and image/text preview paths.

`node --check` passes for changed JavaScript and the browser test. `git diff --check` passes. `node tests/browser-messenger-pdf.mjs` could not bind loopback in this shell (`listen EPERM`). It is ready for isolated execution and checks actual nonblank canvas pixels from a generated PDF, Escape and focus return, anonymous denial, exact download bytes, and unchanged text/image previews. The actual rendered browser result and Windows WebView2 remain unverified here. No production, device or cross-host test was run.

## Static delivery follow-up

PDF assets use the immutable `/ui/v018/vendor/pdfjs-6.5.438/` namespace and explicit shared-registry classification. The pinned-cache fallback is limited to that namespace and only fills a route missing from the pinned release with the current registered vendor bytes. Ordinary canonical requests and all non-vendor routes retain pinned-legacy behavior. Non-vendor cache routes remain capped at 99, this vendor partition at 200, and total routes at 300. Existing per-file 2 MiB, 8 MiB total bytes and 16 MiB JSON release limits are unchanged. The measured Windows bundle is 264 assets, 187 vendor and 77 non-vendor, 5,861,733 bytes; largest asset 1,271,915 bytes.

The isolated `windows-hybrid-fixture/LocalAssetBundle.cs` is not compatible with this PDF bundle. It retains a 100-asset ceiling, does not recognize the vendor subdirectory, and lacks MIME mappings for `.mjs`, `.bcmap`, `.pfb`, `.ttf` and `.wasm`. This fixture was not changed and compatibility is not claimed. The current standard-web route/bundle path is separately covered by registry and cache tests. The standard-cache loopback verification uses uiVersion v018 and is blocked by this shell's loopback EPERM. Registry, pinned-cache smoke, bundle, import-delivery guard and in-process handler tests pass.
