# DICE 0.9.4 deployed-source reconstruction

This is a provenance commit created after deployment, not a claim this SHA existed at deployment. App release 0.9.4 was deployed 2026-12-13 23:06 Hanoi from base 8957ab3 and an uncommitted release overlay. The archived 22-file deployment manifest was rechecked against the running release tree and reconstructed source. External authenticated employee browser behavior was not changed by this reconstruction.

| Report | Change and independently rerun isolated browser evidence |
|---|---|
| FB-20261213-0001 | Compact original/translation gap; translation restore/cache and user isolation passed. |
| FB-20261213-0002 | Multi-step image zoom to 400%, fit and reset passed. |
| FB-20261213-0003 | Panel drag, icon-only rail and restored geometry passed. |
| FB-20261213-0004 | Durable receipt, direct own-report view, failed/ambiguous response handling and one-ticket retry passed in PostgreSQL + browser. |

No secrets, environment configuration, production database or employee records are included. This commit reconstructs provenance; it does not redeploy or close any report by itself.
