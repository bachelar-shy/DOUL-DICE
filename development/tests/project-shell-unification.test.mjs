// Targeted unit regression for DICE-REA-P01:
// 1. Global DICE vertical rail stays consistent in Projects mode (no 48px horizontal top-bar override).
// 2. Project two-level internal navigation uses DICE semantic light/dark theme tokens, active state, and keyboard focus.
// 3. Architecture handoff record passes structural preflight without falsely claiming Lark parity or approval.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {evaluate} from '../tools/check-rea-gate.mjs';

test('phase2-host.css and navigation.css keep the global DICE vertical rail consistent in Projects mode', async () => {
 const phase2Css = await readFile(new URL('../apps/web/v018/phase2-host.css', import.meta.url), 'utf8');
 const navCss = await readFile(new URL('../apps/web/v018/navigation.css', import.meta.url), 'utf8');

 assert.doesNotMatch(phase2Css, /#app\[data-nav=projects\]:has\(#phase2-workspace\.execution-monograph\)[^>]*grid-template-rows:48px/);
 assert.doesNotMatch(phase2Css, /#app\[data-nav=projects\]:has\(#phase2-workspace\.execution-monograph\)>\.rail\{[^}]*flex-direction:row/);
 assert.doesNotMatch(phase2Css, /#app\[data-nav=projects\]:has\(#phase2-workspace\.execution-monograph\)>#nav-divider\{display:none\}/);
 assert.doesNotMatch(phase2Css, /#app:is\(\[data-nav=calendar\],\[data-nav=mail\],\[data-nav=projects\]\)\s+#phase2-main\{[^}]*margin-left:-6px/);
 assert.match(phase2Css, /#app:is\(\[data-nav=calendar\],\[data-nav=mail\],\[data-nav=projects\]\)\{--dice-nav-gap:0px\}/);
 assert.match(phase2Css, /#app:is\(\[data-nav=calendar\],\[data-nav=mail\],\[data-nav=projects\]\)>#nav-divider\{width:6px;justify-self:start;transform:translateX\(-100%\);z-index:3\}/);
 assert.doesNotMatch(navCss, /#app\[data-nav=projects\]:has\(#phase2-workspace\.execution-monograph\)\s+\.app-shortcuts\{display:none\}/);
});

test('project-execution/workspace.css uses shared DICE semantic theme tokens, active states, and keyboard focus rings', async () => {
 const css = await readFile(new URL('../apps/web/project-execution/workspace.css', import.meta.url), 'utf8');

 for (const forbidden of ['--mono-nav:', '--mono-side:', '--mono-nav-text:', '--mono-nav-active:', '#172333', '#374352', '#344254', '#566374', '#79a9fa', '#c2cde0']) {
  assert.equal(css.includes(forbidden), false, `workspace.css must not keep hardcoded Monograph nav color token ${forbidden}`);
 }

 assert.match(css, /\.execution-monograph\s+\.mono-area-rail\{[^}]*background:var\(--feed-background,var\(--soft\)\)[^}]*border-right:1px solid var\(--line\)/);
 assert.match(css, /\.dice-execution\.execution-monograph\s+\.mono-area-rail\s+button\[aria-pressed=true\]\{[^}]*background:var\(--selected\)[^}]*color:var\(--accent-ink,var\(--accent\)\)/);
 assert.match(css, /\.dice-execution\.execution-monograph\s+\.mono-area-rail\s+button:focus-visible\{[^}]*outline:2px solid var\(--accent\);outline-offset:-2px/);

 assert.match(css, /\.dice-execution\.execution-monograph\s+\.execution-sidebar\{[^}]*background:var\(--list,var\(--surface\)\)[^}]*color:var\(--ink\)[^}]*border-right:1px solid var\(--line\)/);
 assert.match(css, /\.dice-execution\.execution-monograph\s+:is\(\.rea-operations-nav,\.execution-sidebar\s+nav\)\s+button\[aria-pressed=true\]\{[^}]*background:var\(--selected\)[^}]*color:var\(--accent-ink,var\(--accent\)\)/);
 assert.match(css, /\.dice-execution\.execution-monograph\s+:is\(\.rea-operations-nav,\.execution-sidebar\s+nav\)\s+button:focus-visible\{[^}]*outline:2px solid var\(--accent\);outline-offset:-2px/);
 assert.match(css, /\.execution-monograph\s+\.execution-more-menu>summary:focus-visible\{[^}]*outline:2px solid var\(--accent\);outline-offset:-2px/);
 assert.match(css, /\.execution-monograph\s+\.mono-nav-group\{[^}]*color:var\(--muted\)[^}]*border-top:1px solid var\(--line\)/);
});

test('DICE-REA-P01 handoff records accepted independent architecture review while release remains pending', async () => {
 const record = JSON.parse(await readFile(new URL('../architecture/rea-handoffs/project-common-shell-unification.json', import.meta.url), 'utf8'));
 assert.deepEqual(evaluate(record, 'preflight'), []);
 assert.deepEqual(evaluate(record, 'architecture'), []);
 assert.equal(record.decision.status, 'accepted');
 assert.equal(record.decision.review.status, 'approved');
 assert.notEqual(record.decision.review.reviewer, record.owner);
 assert.match(record.decision.review.evidence, /2027-01-01 independent read-only architecture\/code approval of corrected P01 candidate 0adaacd0bed4752cbe6088e7f57aa1f8ece043b8/);
 assert.ok(record.checks.filter(c => c.phase === 'architecture').length >= 2);
 assert.ok(record.checks.filter(c => c.phase === 'architecture').every(c => c.status === 'passed' && c.evidence));
 assert.equal(record.checks.find(c => c.id === 'REL-01')?.status, 'pending');
 assert.ok(record.reference.limitations.some(s => /No exact Lark parity/i.test(s)));
 assert.ok(record.reference.limitations.some(s => /Live authenticated Lark desktop\/Projects runtime comparison remains unverified/i.test(s)));
});
