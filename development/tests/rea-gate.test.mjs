import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {evaluate} from '../tools/check-rea-gate.mjs';
const current=()=>JSON.parse(fs.readFileSync(new URL('../architecture/rea-handoffs/windows-desktop.json',import.meta.url)));
test('real record: preflight validates current handoff',()=>{
  assert.deepEqual(evaluate(current(),'preflight'),[]);
});
test('proposed decision and open checks block later gates',()=>{
  const r=current();r.decision.status='proposed';
  r.decision.review={status:'pending',reviewer:'',evidence:''};
  r.checks=r.checks.map(c=>({...c,status:'pending',evidence:''}));
  r.blockers=['synthetic open blocker'];
  assert.ok(evaluate(r,'architecture').includes('ADR not accepted'));
  assert.ok(evaluate(r,'release').includes('release blockers remain'));
});
test('mandatory checks cannot be waived',()=>{
  const r=current();const c=r.checks.find(c=>c.mandatory);
  c.status='not_applicable';c.evidence='fixture';
  assert.ok(evaluate(r,'preflight').includes('mandatory check cannot be waived: '+c.id));
});
test('missing handoff, alternatives, evidence fail',()=>{
  const r=current();r.reference.summary='missing.md';r.decision.alternatives=['one'];r.checks[0].status='passed';
  const e=evaluate(r,'preflight');
  assert.ok(e.includes('reference summary missing from worktree'));
  assert.ok(e.includes('compare at least two alternatives'));
  assert.ok(e.some(s=>s.startsWith('missing evidence')));
});
test('self review is insufficient',()=>{
  const r=current();r.decision.status='accepted';r.decision.review={status:'approved',reviewer:r.owner,evidence:'fixture'};
  assert.ok(evaluate(r,'architecture').includes('independent architecture review not approved'));
});
test('synthetic acceptance: release still requires all checks and no blockers',()=>{
  const r=current();r.decision.status='accepted';r.decision.review={status:'approved',reviewer:'independent fixture QA',evidence:'fixture'};
  r.checks=r.checks.map(c=>({...c,status:'passed',evidence:'synthetic only'}));
  assert.deepEqual(evaluate(r,'architecture'),[]);
  assert.ok(evaluate(r,'release').includes('release blockers remain'));
  r.blockers=[];assert.deepEqual(evaluate(r,'release'),[]);
});
