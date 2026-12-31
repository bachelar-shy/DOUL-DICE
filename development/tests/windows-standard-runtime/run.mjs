// Run only on the authorized Windows test PC with a newly created Temp folder.
// Actual DICE SQLite web service, synthetic accounts and identical data.
// No installed DICE files, user data, HTTPS trust policy, or production services.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createDice} from '../../services/server.mjs';
const [nativeExe,root]=process.argv.slice(2);
assert.equal(process.platform,'win32');assert.equal(process.arch,'x64');
assert.ok(nativeExe&&root&&fs.statSync(root).isDirectory());
assert.ok(path.resolve(root).toLowerCase().startsWith(path.resolve(os.tmpdir()).toLowerCase()+path.sep));
const services={},origins={};
const modes=['A0','A1'];
const report={scope:'Actual Windows x64 WebView2 on isolated DICE SQLite synthetic data, loopback HTTP. Not production HTTPS/auth or actual installed DICE shell.',os:os.release(),node:process.version,conditions:{cold:'10 cold-process fresh-profile launches per arm, 2 warmup pairs excluded; OS cache not reset',warm:'30 ordinary navigations per arm across five balanced blocks, 4 warmup pairs excluded; fresh process per block, persistent profile per arm'},arms:{A0:{cold:[],warm:[]},A1:{cold:[],warm:[]}},runs:[],failures:[]};
async function seed(origin){
 const login=await fetch(origin+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:'minh'})});
 const {token}=await login.json();assert.ok(token);
 for(let i=0;i<20;i++){
  const r=await fetch(origin+'/api/rooms/general/messages',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({client_id:randomUUID(),text:'Synthetic Windows cache probe '+i})});
  assert.equal(r.status,201);await r.arrayBuffer();
 }
}
async function probe(mode,condition,id,profile,count){
 const out=path.join(root,mode+'-'+condition+'-'+id+'.json'),started=performance.now();
 const child=spawn(nativeExe,[origins[mode]+'/',profile,out,String(count)],{windowsHide:false,stdio:'ignore'});
 const status=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{child.kill();reject(Error('Probe timeout '+mode+' '+condition+' '+id))},Math.min(120000,20000+count*10000));
  child.once('error',e=>{clearTimeout(timer);reject(e)});
  child.once('exit',(code,signal)=>{clearTimeout(timer);resolve({code,signal})});
 });
 const result=JSON.parse(fs.readFileSync(out,'utf8'));
 const record={mode,condition,id,wallMs:performance.now()-started,...result};
 report.runs.push(record);
 assert.equal(status.code,0,JSON.stringify(record));assert.equal(result.passed,true);assert.equal(result.samples.length,count);assert.ok(result.runtime);
 return record;
}
function pct(xs,p){return xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]}
function summarize(rows){
 const fields={readyMs:r=>r.readyMs,authMs:r=>r.authMs,usableMs:r=>r.usableMs,privateBytes:r=>r.processTree.privateBytes,transfer:r=>r.resources.transfer};
 return {n:rows.length,...Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,{p50:pct(rows.map(f),.5),p95:pct(rows.map(f),.95)}]))};
}
try{
 for(const mode of modes){
  services[mode]=createDice({database:path.join(root,mode+'.sqlite'),standardWebCache:mode==='A1'});
  origins[mode]=await services[mode].start();await seed(origins[mode]);
 }
 for(let i=-2;i<10;i++)for(const mode of (i%2===0?modes:modes.slice().reverse())){
  const result=await probe(mode,'cold',i,path.join(root,mode+'-cold-profile-'+i),1);
  if(i>=0)report.arms[mode].cold.push({...result.samples[0],initializeMs:result.initializeMs,wallMs:result.wallMs});
 }
 // Two two-navigation warmup blocks, then five six-navigation blocks.
 for(let block=-2;block<5;block++)for(const mode of (block%2===0?modes:modes.slice().reverse())){
  const result=await probe(mode,'warm',block,path.join(root,mode+'-persistent-profile'),block<0?2:6);
  if(block>=0)report.arms[mode].warm.push(...result.samples);
 }
 for(const mode of modes)for(const condition of ['cold','warm'])report.arms[mode][condition+'Summary']=summarize(report.arms[mode][condition]);
 assert.equal(report.arms.A1.warmSummary.transfer.p50,0);
 assert.ok(report.arms.A0.warmSummary.transfer.p50>0);
 // First navigation in last fresh process uses the persistent profile.
 const reopened=report.runs.filter(r=>r.mode==='A1'&&r.condition==='warm').at(-1);
 assert.equal(reopened.samples[0].resources.transfer,0);
 report.passed=true;
 console.log(JSON.stringify({passed:true,runtime:report.runs[0].runtime,summary:Object.fromEntries(modes.map(m=>[m,{cold:report.arms[m].coldSummary,warm:report.arms[m].warmSummary}])),persistentReopenTransfer:reopened.samples[0].resources.transfer}));
}catch(e){report.failures.push(String(e));report.passed=false;throw e}
finally{
 for(const svc of Object.values(services))await svc.close();
 fs.writeFileSync(path.join(root,'windows-runtime-report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}
