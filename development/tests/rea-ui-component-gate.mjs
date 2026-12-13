// Independent, fail-closed visual/interaction acceptance audit.
// Never interpret an ordinary functional test or a recorded source capture as parity.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
// Local archives are supplied explicitly; logical paths never expose a host.
function evidencePath(p){
 if(p.startsWith('candidate:/'))return resolve(process.env.DICE_REA_CANDIDATE_ROOT??fileURLToPath(new URL('../',import.meta.url)),p.slice(11));
 if(p.startsWith('source:/')){if(!process.env.DICE_REA_SOURCE_ROOT)throw Error('Set DICE_REA_SOURCE_ROOT to the private source evidence archive');return resolve(process.env.DICE_REA_SOURCE_ROOT,p.slice(8))}
 return p
}
import assert from 'node:assert/strict';
const path=new URL('../specs/phase2-release/REA_UI_COMPONENT_CONTRACT_20261206.json',import.meta.url);
const input=JSON.parse(await readFile(path,'utf8'));
const args=new Set(process.argv.slice(2));
assert.ok([...args].every(x=>['--verify-local-evidence','--require-parity'].includes(x)),'Unknown argument');
const isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const refs=new Map(),counts=new Map(),ids=new Set(),parents=new Set(),remaining=[];
function addRefs(values){
 assert.ok(Array.isArray(values));
 for(const r of values){assert.ok(typeof r.path==='string'&&r.path.length>0&&isHash(r.sha256),'Invalid evidence reference');if(refs.has(r.path))assert.equal(refs.get(r.path),r.sha256,'Conflicting evidence hashes');refs.set(r.path,r.sha256)}
}
addRefs([input.baseline.previous_ledger]);
const prior=JSON.parse(await readFile(evidencePath(input.baseline.previous_ledger.path),'utf8'));
assert.equal(prior.release_commit,input.baseline.commit);
const allowedParents=new Map(prior.obligations.map(x=>[x.id,x.module]));
let states=0,passed=0,blocked=0;
for(const row of input.components){
 assert.ok(!ids.has(row.id),'Duplicate component');ids.add(row.id);parents.add(row.parent);
 assert.equal(allowedParents.get(row.parent),row.module,'Component module/parent mismatch');
 assert.ok(['open','blocked_source_entitlement','verified'].includes(row.gate));
 assert.ok(['live_readonly','archived_observation'].includes(row.source_state));
 assert.ok(row.component&&row.observed_source&&row.data_binding&&row.acceptance&&row.required_states.length);
 assert.ok(row.source_evidence.length);addRefs(row.source_evidence);addRefs(row.candidate_baseline);
 const counter=counts.get(row.module)??{components:0,states:0,verified:0,blocked:0};counter.components++;
 const names=new Set();let complete=true;
 for(const state of row.required_states){
  assert.ok(state.id&&state.description&&!names.has(state.id));names.add(state.id);
  states++;counter.states++;assert.ok(['open','verified'].includes(state.comparison));
  assert.ok(Array.isArray(state.matched_evidence));
  if(state.comparison==='verified'){
   // The future reviewer supplies independent same-scenario evidence.
   const m=state.match;
   assert.ok(m&&typeof m.scenario==='string'&&m.scenario.trim()&&typeof m.fixture==='string'&&m.fixture.trim(),'Missing matched replay identity');
   assert.ok(Array.isArray(m.viewport)&&m.viewport.length===2&&m.viewport.every(n=>Number.isInteger(n)&&n>0),'Missing exact viewport');
   assert.equal(m.source_observed,true);assert.equal(m.candidate_observed,true);assert.equal(m.interaction_verified,true);assert.equal(m.data_verified,true);
   assert.ok(m.source?.length&&m.candidate?.length&&state.matched_evidence.length,'Missing paired evidence');addRefs(m.source);addRefs(m.candidate);addRefs(state.matched_evidence);
   passed++;counter.verified++;
  }else{complete=false;remaining.push(row.id+'/'+state.id)}
 }
 if(row.gate==='blocked_source_entitlement'){blocked++;counter.blocked++}
 if(row.gate==='verified')assert.ok(complete,'Component marked verified before all states');
 if(complete)assert.equal(row.gate,'verified','Component status inconsistent');
 counts.set(row.module,counter)
}
assert.deepEqual([...parents].sort(),[...allowedParents.keys()].sort(),'Original obligation missing');
let checked=0;
if(args.has('--verify-local-evidence')||args.has('--require-parity')){
 for(const [p,h] of refs){const actual=createHash('sha256').update(await readFile(evidencePath(p))).digest('hex');assert.equal(actual,h,'Evidence hash mismatch: '+p.split('/').at(-1));checked++}
}
console.log(JSON.stringify({baseline:input.baseline.version,components:ids.size,states,verified:passed,open:remaining.length,blockedComponents:blocked,originalObligations:parents.size,uniqueEvidenceFiles:refs.size,checkedEvidenceFiles:checked,modules:Object.fromEntries(counts),releaseGate:remaining.length===0&&blocked===0?'pass':'hold'},null,2));
if(args.has('--require-parity')&&(remaining.length||blocked))process.exitCode=2;
