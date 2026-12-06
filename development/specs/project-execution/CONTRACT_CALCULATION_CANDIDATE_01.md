# Contract calculation candidate — synthetic validation only
The executable candidate is tests/fixtures/project-contract-calculation-candidate.mjs, invoked only by tests/project-contract-calculation-candidate.test.mjs. No runtime route, persistence, approval or payment. Inputs are explicit fixture facts; a confirmed flag/hash is not authenticated source evidence. All monetary values are nonnegative integer minor units with supplied currency/scale/tax basis. No implicit rounding, tax, exchange rate, date or payable dependency. Exact BigInt arithmetic; unsupported corrections, dependency or missing terms rejected. All candidate outputs deny payment authorization.

| C case | Candidate evidence | Remaining before acceptance |
|---|---|---|
| C01 | Fixed milestone trigger must match confirmed supplied evidence; missing confirmation/hash rejected | Actual contract and evidence validation, combinations, authority and workflow |
| C02 | 40% then 65% less prior certification; excludes receipt as certification | Authoritative ledger, same-basis history, reconciliation, amendments |
| C03 | Not exercised | Period, proration, overlap, recurring terms |
| C04 | Partial: mismatched version/effective date rejected | Approved amendments and reproducible historic calculations |
| C05 | Requested 100, certified 80, invoice 80, settlement 50; disputed 20, outstanding 30; partial invoicing separated | Actual supplier review, invoice and payment allocation, authorization |
| C06 | Explicit independent receipt/payment due dates; unknown or dependent terms rejected | Contract-specific due-date rules and confirmed conditional payment |
| C07 | Not exercised | Advance/recovery/retention, releases, credits, reversals |
| C08 | Partial: duplicate certification ID and mismatched project/contract/counterparty/version rejected | Persisted idempotency, stale writes, source ACL, overlapping periods |
| C09 | Not exercised as authority case; all outputs payment_authorized=false | Restricted finance roles and approval separation |
| C10 | Explicit basis mismatch rejection, exact/half-up rounding and large integer amounts | Real tax/FX rules, source rate/date, multi-currency ledger |
| C11 | Not exercised end-to-end | Native authorized accounting import/allocation/reconciliation |
| C12 | Not exercised | Prefill and staff UX with confirmed schedule and evidence |

Six named unit tests pass; none of the full C01–C12 acceptance cases is declared closed. Existing CONTRACT_PROGRESS_CLAIMS.md remains authoritative requirements. No signed contract examples or approved finance policies supplied/verified during this increment.
