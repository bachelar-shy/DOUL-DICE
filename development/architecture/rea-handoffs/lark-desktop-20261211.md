# Lark desktop REA handoff — 2026-12-11

Sources: analysis/lark-cloud-binary-delta-20261211.md and analysis/lark-native-deep-research-20261202.md; official Windows x64/macOS ARM64 packages, read-only REA 7.1.0. No proprietary source/assets included.

| ID | Verified finding | Evidence / limitation |
|---|---|---|
| LD-01 | Windows installer and internal executable x64 PE; internal version 8.10.0.45. | ev_c8f88cb242057f47c3574ef96301fedf50cad29354fb195ad0911d9631c6c747; certificate record is not trust-chain/install verification. |
| LD-02 | macOS ARM64 Mach-O; bundle 147.0.7727.149. | ev_584d4fc5914d0d027eaa6d9b0c63a040c46c49180d065ee1d7d50a73c62a7ecf. OS version schemes differ. |
| LD-03 | 25 matching webcontent ASAR pairs have identical SHA-256, including Messenger, Contacts, Calendar, Mail, Tasks and Meetings. | 12/11 report; proves shared assets, not live behavior or that all UI is web-rendered. |
| LD-04 | macOS Lark Framework exports LarkMain, WebframeResize and WebviewResize; installed framework includes Chromium-family resources. | ev_d36e36236e58d6efb657216610acb21e7a28fbb23c7c4a07e1e73e599fd8abf2; exact Windows engine/stock Electron/private call paths unresolved. |

Original package SHA-256: Windows 08c2cb7d2b74b642bcb3ff6795195d5f76012930866f77ae67976c7d9b3cf94b; macOS 06f7952fb5e9a08eb9886fadc95c21d8a44c1f425e268101c2b69634283073e3.

Inference for DICE: prioritize a shared UI/build with platform shell and independent server. Compare local versioned assets, native integrations and secure cache separately. Do not assume identical technology is required. Windows runtime original comparison remains open.
