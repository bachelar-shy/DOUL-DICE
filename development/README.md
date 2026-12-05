# dice
Independent business messenger. DOUL Task and supervision app integration are explicitly out of scope.
Status: v0.0.24 development source. Local fixture tests use synthetic users and messages on loopback; the operating service is separate.
## Start
Requires Node.js 24+ with node:sqlite. Run `npm test`, then `npm run dev` and open http://127.0.0.1:18823 on the Mac.
The prototype offers two fictional users and a shared test chat. Identity selection is a development stub, not real authentication. No public tunnel or employee use is authorized.
## Records
- specs/product.md — requirements and release gates
- architecture/decisions.md — choices and unresolved tradeoffs
- ../analysis/rea-reconstruction-standard.md — authorized UX research method
- specs/release-handoff-v024.md — release status and next steps; detailed evidence is private local material
