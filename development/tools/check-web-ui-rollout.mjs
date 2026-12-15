// Offline rollout preflight. Never contacts or changes a deployment.
// The reviewed, operator-supplied plan is the trust input, not a signature.
// Each staged release directory must match its explicitly approved build.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiRelease,readWebUiRelease,createWebUiCache} from '../services/web-ui-cache.mjs';
const hex=/^[0-9a-f]{64}$/;
const name=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
function fields(value,keys){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||!keys.every(k=>Object.hasOwn(value,k)))throw Error('Invalid rollout plan fields');
}
const validGen=x=>Number.isSafeInteger(x)&&x>0;
function child(base,value){
 if(typeof value!=='string'||!value||path.isAbsolute(value)||value.split(/[\\/]/).some(p=>p==='.'||p==='..'||!p))throw Error('Expected relative staging path');
 const file=fs.realpathSync(path.join(base,value));
 if(!file.startsWith(base+path.sep))throw Error('Staging path outside plan directory');
 return file;
}
export function checkRollout(plan,base){
 fields(plan,['schema','current','candidate','retained','nodes']);
 if(plan.schema!==1||!Array.isArray(plan.retained)||plan.retained.length>2||!Array.isArray(plan.nodes)||!plan.nodes.length||plan.nodes.length>16)
  throw Error('Invalid bounded rollout plan');
 base=fs.realpathSync(base);
 for(const release of [plan.current,plan.candidate,...plan.retained]){
  fields(release,['generation','build','artifact']);
  if(!validGen(release.generation)||typeof release.build!=='string'||!hex.test(release.build))throw Error('Invalid approved build/generation');
 }
 if(plan.candidate.generation<=plan.current.generation||plan.candidate.build===plan.current.build||
    plan.retained.some(r=>r.generation>=plan.current.generation))throw Error('Non-monotonic rollout');
 const releases=[plan.current,plan.candidate,...plan.retained],byBuild=new Map(),generations=new Set();
 for(const r of releases){
  if(byBuild.has(r.build)||generations.has(r.generation))throw Error('Duplicate build/generation');
  const artifact=readWebUiRelease(child(base,r.artifact));
  if(artifact.build!==r.build)throw Error('Artifact does not match approved build');
  byBuild.set(r.build,{...r,artifact});generations.add(r.generation);
 }
 const completeSet=[...byBuild.keys()].sort();
 const receipts=[],ids=new Set();
 for(const node of plan.nodes){
  fields(node,['id','currentSource','candidateSource','artifactDirectory']);
  if(typeof node.id!=='string'||!name.test(node.id)||ids.has(node.id))throw Error('Invalid or duplicate node');
  ids.add(node.id);
  const staged=child(base,node.artifactDirectory);
  if(!fs.statSync(staged).isDirectory())throw Error('Node artifact directory required');
  const installed=new Map();
  for(const build of completeSet){
   const local=readWebUiRelease(child(staged,build+'.json'));
   if(local.build!==build)throw Error('Node artifact does not match approved build: '+node.id);
   installed.set(build,local);
  }
  for(const [role,src,approved] of [['current',node.currentSource,plan.current],['candidate',node.candidateSource,plan.candidate]]){
   const registry=loadDesktopUiRoutes(child(base,src));
   const built=createWebUiRelease(registry);
   if(built.build!==approved.build)throw Error('Staged source differs from approved build: '+node.id+' '+role);
   // Validate that the exact set can actually construct a serving cache.
   const retained=[...byBuild.values()].filter(r=>r.build!==approved.build).map(r=>installed.get(r.build));
   const cache=createWebUiCache(registry,{retained,generation:approved.generation});
   if(cache.build!==approved.build||cache.generation!==approved.generation)throw Error('Cache identity mismatch');
   receipts.push({node:node.id,role,build:cache.build,generation:cache.generation,retained:retained.map(r=>r.build).sort()});
  }
 }
 return {status:'STATIC_PREFLIGHT_PASS',scope:'offline staged sources and actual staged artifact files only; not live node verification or deployment approval',nodes:receipts,remaining:['Verify live node artifact availability and trusted promotion configuration','Approve API/database backward compatibility and rollback','Verify proxy/TLS/WSS and real Windows runtime','Obtain independent architecture/release approval']};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const file=process.argv[2];if(!file||process.argv.length!==3)throw Error('Usage: check-web-ui-rollout PLAN.json');
 const full=fs.realpathSync(file);if(!fs.statSync(full).isFile()||fs.statSync(full).size>64*1024)throw Error('Invalid plan file');
 console.log(JSON.stringify(checkRollout(JSON.parse(fs.readFileSync(full,'utf8')),path.dirname(full)),null,2));
}
