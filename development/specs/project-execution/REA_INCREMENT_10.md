# REA increment 10 — deeper official walkthroughs and precision-limited static rechecks
Date: 2026-12-06 ICT. Analysis only, eight scoped products, K1–K7 design and implementation hold. No purchase, account creation, application installation, customer-data access or modification, commit/push or production change.

Evidence root: /Users/automation/DOUL/dice/.data/rea-evidence/project-products-20261206.7drTkA/round10.xZ5lvb.

## 1. Official guided UI evidence
Milient six existing public Storylane guided scenarios: replays with first additional Next action, followed by a deeper bounded replay with up to three further Next actions. All six deeper replays reported 12 completed recorded steps (including initial navigation, waits and guided clicks); the number is a replay action count, not a product business-workflow click count. All final screenshot hashes verified. Demo 02 and 03 final AX sometimes transient/empty; use the last nonempty earlier step evidence, not a claimed terminal success. Captures are simulation-only, not authenticated product behavior. No business state changed.
- demo-02-deep.bundle.json: ev_15d8e54a2d0c646f51004ecd02ff64c62c821b16dab84dedda5161df48519fba; Offer: client and offer name; introduction; phase estimate and role hours/cost.
- demo-03-deep.bundle.json: ev_89a53d0df639e89d7da7dbfb4fb1104d1c0cc0ec52c8bf010dba8d3666c12d7e; Project: new project; select existing template via dropdown; no completed project creation claimed.
- demo-04-deep.bundle.json: ev_d7ee881d7b0c1daa5755ece2bb20aae281d3b5c947f58209cfbf7c834fa33d72; Resource planner: available hours, week and project selection.
- demo-05-deep.bundle.json: ev_90ddb94b9a97ee26f8f1609ab8fa344f6a9ef0db9a70868ef748208376a7246f; Timesheet: project, duration, optional description, activity selection, save prompt.
- demo-06-deep.bundle.json: ev_8a57d6c6910bed3db122dd0022866a1e915560c08f65ac5b7f2911f15dbb2c10; Time approval: notification queue, filters, adjustment, selected-hours approval, simulated approved state.
- demo-07-deep.bundle.json: ev_61d8e6051278f64499217c675c260c787f8a62b341783903284eb593cbf24530; Dashboard: attention-needed project, billable rate and overdue invoice indicator.

Projectworks official demo discovery from https://www.projectworks.com/blog/user-interface-update-oct25 and https://www.projectworks.com/features/custom-reporting. Public Storylane embeds were opened through their published navigation links, no authentication or private endpoint calls. Two initial and two start-button replays verified. UI update is documented cosmetic only; underlying permissions/functions are not established by the simulation. Custom reporting plan/skill conditions: https://www.projectworks.com/blog/new-custom-reporting (Scale/Unleash, standard reports separate; analytic skill helpful).
- Initial projectworks-custom-report.bundle.json: ev_1f6a3e607aeee3488740832199eb776411317b05293b0023111bf66349167e03.
- Initial projectworks-ui.bundle.json: ev_43ee1a20e576eecd46ff53fca6b0c8535160c033da91638fb2ee54a7bb06b256.
- Guided start projectworks-custom-report-start.bundle.json: ev_2f0eaa0719a37af5dd8e2285c34b5fe68af3720ec75046a39178cb244c2e31c2; Reports menu, separate Custom Reporting tab.
- Guided start projectworks-ui-start.bundle.json: ev_90a39da5831c565a1fb9b84af73f7bd556f74f4227c558a5d5e57bf33a97662e; Icon-based sidebar guidance, Next navigation.

Raw capture and digest registers: demo-next-register.json, deeper-demo-register.json, projectworks-start-register.json, official-demo-discovery.json. No whole-demo completion, actual permission/finance result, elapsed employee time or input count established.

## 2. REA evaluator budget remediation
Previous 13 limited files were identified by exact asset path/hash and analysis coverage observations. Every original limit was alias-selections (default 512). Official REA javascript-artifact-reconstruction guide documents semantic_precision; increased only alias_selections to 2048, plus normal per-file graph/worker bounds. Reanalysis on the same recovered scopes, exact file hashes preserved. All 13 syntax-parsed with no parse failure, but all 13 remain limited. Do not label this resolved. Residual classifications: {"alias-selections": 13}.
- retry-monograph-renderer.summary.json: ev_2ffdcafbe33f62dc4fcb1e669fb86c4e55ffb17e1d503f1ba40aa445284b5c01; 1 files; 2,012 AST nodes; 71 findings; examination limited 1.
- retry-monograph-web.summary.json: ev_9841857463e9a74e67d8aaed431e65e526be5414e4c8a00baeba1ea991fad66a; 1 files; 11,066 AST nodes; 683 findings; examination limited 1.
- retry-npc-outlook.summary.json: ev_d0606eb11f0b34633f92f904db2c31933e420804cbae00761ccf079db364c7d4; 11 files; 64,545 AST nodes; 641 findings; examination limited 11.

Selection inventory remains 61 distinct recovered sources (48 previously examination-complete, 13 still limited). Retry is not 13 new unique files; no full semantic equivalence claim. Remaining static limits require more granular provenance-safe analysis or acceptance as explicit unresolved questions, not arbitrary unbounded budget increases.

## 3. Acquisition and documentation boundaries
- Newforma NPC Windows main and Deltek PIM main installers remain unavailable without entitled distribution access. Official references rechecked: https://projectcenter.help.newforma.com/navigation/dialog-boxes/client_install_configuration_dialog_box/ and https://help.deltek.com/product/PIM/24.1/DeltekPIMHelp.html . Newforma BIM Track Autodesk add-in is not NPC and is excluded.
- Deltek 24.1 help table of contents documents local file management, document issuance, approval, historical issue, version markup and email workflows. It is a historical-version topic inventory, not runtime or new core installer evidence. No new exhaustive manual count asserted.
- Monograph vendor webinar catalogue includes reports, forecasting, profitability and consultant/email automation demos; vendor video descriptions only, playback not verified: https://monograph.com/webinars/make-better-business-decisions-with-monograph and https://monograph.com/webinars/new-in-monograph-smart-inbox-weekly-pulse-project-notes-batch-invoicing-and-more-2025-q3 .
- K0 remains open: authenticated original product cases (45) and full installer acquisition unresolved; previous 132 registered official URLs unchanged. No signed-contract claim or supplier settlement actual execution verified. No new DICE architecture or product code.
