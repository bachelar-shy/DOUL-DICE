import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync,mkdirSync,realpathSync,readFileSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { initializeLeaveCheckpoint,openLeaveCheckpoint } from '../leave/src/checkpoint-store.mjs';
import { resetDigest,testResetKind,validateTestReset } from '../leave/src/reset-approval.mjs';

const exec=promisify(execFile);
const cli=fileURLToPath(new URL('../tools/workplace-leave-reset.mjs',import.meta.url));
function fixture(t){
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'dice-test-reset-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const data=join(dir,'workplace-test-8444');mkdirSync(data,{mode:0o700});
  const checkpointPath=join(data,'leave-test-8444.sqlite');
  const core=join(dir,'identity.sqlite');writeFileSync(core,'existing DICE fixture bytes',{mode:0o600});
  const config={checkpointPath,hosts:['one.example.invalid:8444','two.example.invalid:8444'],accounts:['reviewer','other'],reviewer:'reviewer',alternate:'other'};
  const configBytes=Buffer.from(JSON.stringify(config));
  const now=Date.now();
  const approval={kind:testResetKind,tenant:'dice-test-8444',route:'/api/workplace/leave',port:8444,generation:6,
    approvalId:'af6959bd-aaaa-4b77-a949-77afb480a322',runtimeSha256:'a'.repeat(64),workplaceConfigSha256:resetDigest(configBytes),
    legacyApp:join(dir,'reviewed-source','app'),checkpointPath,hosts:config.hosts,issuedAt:now-1000,expiresAt:now+120000};
  const configPath=join(dir,'config.json'),approvalPath=join(dir,'approval.json');
  writeFileSync(configPath,configBytes,{mode:0o600});
  const approvalBytes=Buffer.from(JSON.stringify(approval));
  writeFileSync(approvalPath,approvalBytes,{mode:0o600});
  const run=action=>{
    const args=[cli,action,approvalPath,resetDigest(approvalBytes),configPath];
    return exec(process.execPath,args,{encoding:'utf8'});
  };
  return {approval,config,configBytes,core,now,run};
}

test('scoped test reset initializes only the frozen 8444 seed, exclusively across simultaneous invocations',async t=>{
  const {config,core,run}=fixture(t);
  assert.equal(JSON.parse((await run('verify')).stdout).status,'approved');
  const outcomes=await Promise.allSettled([run('initialize'),run('initialize')]);
  assert.equal(outcomes.filter(item=>item.status==='fulfilled').length,1);
  const store=openLeaveCheckpoint(config.checkpointPath,undefined,{readOnly:true});
  try{
    const receipt=store.status();
    assert.equal(receipt.source.kind,testResetKind);assert.equal(receipt.frozen,true);
    assert.deepEqual(store.read('fixture',s=>({requests:s.requests.length,receipts:s.receipts.length,grants:s.grants.length})),{requests:0,receipts:0,grants:4});
  }finally{store.close();}
  rmSync(config.checkpointPath);
  await assert.rejects(run('initialize'),/EEXIST/);
  assert.equal(readFileSync(core,'utf8'),'existing DICE fixture bytes');
});

test('owner reset approval rejects alternate hosts, tenant, route, generation, core files and expired approvals',t=>{
  const {approval,configBytes,core,now}=fixture(t);
  for(const delta of [
    {tenant:'operating-dice'},{route:'/api/workplace/attendance'},{port:10007},{generation:7},
    {legacyApp:join('/', 'another-runtime')},{checkpointPath:core},
    {hosts:['other.example.invalid:8444','two.example.invalid:8444']},
    {expiresAt:now},{issuedAt:now+1},{runtimeSha256:'malformed'},
  ])assert.throws(()=>validateTestReset({...approval,...delta},configBytes,{now}),/Invalid|differ/);
  assert.throws(()=>initializeLeaveCheckpoint(core,{state:{},source:{kind:testResetKind}}),/scoped/);
  assert.equal(readFileSync(core,'utf8'),'existing DICE fixture bytes');
});

test('a preexisting test checkpoint is preserved even with an otherwise valid reset approval',async t=>{
  const {config,run}=fixture(t);
  writeFileSync(config.checkpointPath,'preexisting fixture state',{mode:0o600});
  await assert.rejects(run('initialize'),/EEXIST/);
  assert.equal(readFileSync(config.checkpointPath,'utf8'),'preexisting fixture state');
});
