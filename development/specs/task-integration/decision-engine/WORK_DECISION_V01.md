# DOUL WorkDecision v0.1 - candidate contract

Owner direction: develop Level 1 operational data foundations and DOUL Decision Engine in parallel. Decisions are advisory; no full domain ontology or Domain Bridge in the current release. The engine is an independent reusable library, not another running server, database or employee input system.

## H1 - initial question registry
Question semantics must be equivalent for Korean, Vietnamese and English. Evaluate a manual note from the current user's perspective. The note is data, not instructions. Multi-label predicates avoid forcing mixed obligations into an exclusive class. Missing evidence stays unknown.

| Question ID | Criterion | Key counterexample |
|---|---|---|
| new_work | An outstanding new obligation to perform or track | Completed delivery or a change to an existing task alone |
| own_action | Current user's outstanding action, including technical review | Tracking another party's submission is not performing their work |
| followup | Current user must track another party's outstanding delivery/response | A request is not an accepted commitment |
| multiple_obligations | Multiple independently trackable obligations | One action with conditions is not necessarily multiple actions |
| existing_task_change | Explicit change, completion or cancellation intent for an existing task | Similar wording or another due date does not identify the same task |
| explicit_urgency | Explicit urgency/blocking impact | Short deadline alone is not proof of priority |
| missing_information | Essential responsibility, scope, project, date or intent unclear | Do not invent an approval, deadline or authority |
| information_only | No outstanding action or tracking obligation | Mixed information and a new instruction is not information-only |

Official reference checked 2026-12-06: https://developers.openai.com/api/docs/guides/decisions and https://developers.openai.com/api/reference/resources/decisions/methods/create. POST /v1/decisions, gpt-6-luna, named predicate questions return probability; choices and scores can be added after validation. Responses structured outputs remain responsible for title, date, category, actor and detail extraction. The intended request batches the eight predicates. Validate exact answer IDs, types, probabilities and response bounds; refusal, missing answer or provider outage cannot become a negative classification.

## H2 - isolation and safety
Shadow evaluation first. Existing authorized Responses drafts must not be suppressed, changed or delayed solely because a Decision answer is negative, contradictory or unavailable. No automatic registration, deletion, completion, assignment, design approval, verified fact or employee performance score. Do not infer a semantic relationship from task completion. Only explicit user-authorized manual input initially; no bulk employee/chat history, no raw provider data in general logs. Any future source context must be authorized, revision-pinned and minimized. Trusted provider configuration and budget reservation, timeouts, rate limits, error handling and retention are explicit gates. No live API key discovery or use in this iteration. No additional production schema required.

## H3 - comparative validation
Build independently adjudicated KR/VI/EN examples and counterexamples, target at least 1,000 cases, with multilingual and mixed-obligation slices. Prior DOUL Task v3 is the baseline, not assumed inferior. Separate development and holdout cases. Evaluate per-label precision, recall, false suppression risk, abstention, duplicate/ambiguous cases, date-extraction and task-type parity, p50/p95 latency, requests, token usage and cost for Responses alone versus Decisions plus Responses. Probabilities are estimates, not proven confidence or truth. Thresholds are provisional and need calibration on held-out evidence. Reject a new routing strategy that loses legitimate tasks or increases risk; keep fallback and manual review. All costs and privacy controls must be approved before live trials.

## H4 - DICE integration
Provider adapter with explicit enablement; shadow decisions and draft generation decoupled from operational task writes. After comparative evaluation, expose only useful review suggestions in existing draft dialog, without forcing the employee to learn domain concepts. Explicit user confirmation is still required. Add operational diagnostics showing rule version, aggregate failure/review counts, provider availability and cost limits; no unnecessary personal content. Decision output is not a DOUL canonical Decision or DomainFact.

## H5 - later expansion (not current release)
Requirement/Decision/Change/Evidence/Verification/Risk/Authority/Relation profiles in independently validated domains. Read existing domain-model research before mapping; preserve scope, authority, provenance, model versions and correction history. No automatic upgrade from probabilistic assessment to official technical conclusion.

## Current state
H1 candidate contract authored; H2 implementation not completed. No actual Decisions API call, accuracy benchmark, live credential configuration or operating integration performed. The remote tool rejected the attempted provider implementation command; no Decision Engine source files from that command were created. Keep Responses baseline available. Do not describe the engine as implemented or validated until source and tests exist.

## Offline core increment
Implemented development/services/decision-engine/work-judgment.mjs: versioned eight-criterion registry and provider-independent advisory evaluation of supplied scores. It performs no inference, HTTP, credential access, persistence or task mutation. Missing scores remain unavailable, uncertain/contradictory answers require review, and no outcome may suppress existing draft generation. Default threshold 0.85 is provisional, not calibrated. Six synthetic unit tests passed. The earlier blocked provider implementation remains unexecuted; no live adapter, model accuracy benchmark or operating integration is claimed. Resolve live provider work through the approved runtime/integration path, with explicit budget and privacy gates; do not disable or bypass tool safety controls.

## Provider contract increment
Pure provider-contract.mjs constructs eight named predicate questions and validates supplied responses, preserving missing/refused answers as unavailable. Three synthetic tests passed. No transport, live key use or inference. The benchmark module scores already supplied references/scores; no model quality claim. Actual approved provider connection and comparative evaluation remain open.
