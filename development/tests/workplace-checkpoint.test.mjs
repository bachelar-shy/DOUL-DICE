import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { execute } from '../leave/src/domain.mjs';
import { state,grant,TODAY } from '../leave/tests/fixtures.mjs';
import { initializeLeaveCheckpoint, openLeaveCheckpoint } from '../leave/src/checkpoint-store.mjs';

const source={kind:'reviewed-live-export',evidenceSha256:'a'.repeat(64),runtimeSha256:'b'.repeat(64)};
function fixture(t) {
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'dice-leave-checkpoint-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return {dir,path:join(dir,'leave.sqlite')};
}

test('checkpoint freezes writes across processes and retains the full receipt after reopen',t=>{
  const {dir,path}=fixture(t);
  initializeLeaveCheckpoint(path,{state:state(),source});
  assert.throws(()=>initializeLeaveCheckpoint(path,{state:state(),source}),{code:'EEXIST'});
  const first=openLeaveCheckpoint(path);
  t.after(()=>first.close());
  const boot=first.status();
  assert.equal(boot.frozen,true);
  assert.throws(()=>first.write('fixture',()=>{}),/maintenance/);
  first.setFrozen(false,boot.revision,boot.sha256);
  const key='checkpoint-grant', command=s=>execute(s,'owner','grant',grant(),key,TODAY);
  const original=first.write('fixture',command);
  const applied=first.status();
  const cli=fileURLToPath(new URL('../tools/workplace-leave-checkpoint.mjs',import.meta.url));
  const freeze=spawnSync(process.execPath,[cli,'freeze',path,String(applied.revision),applied.sha256],{encoding:'utf8'});
  assert.equal(freeze.status,0,freeze.stderr);
  const frozen=JSON.parse(freeze.stdout);
  assert.equal(frozen.frozen,true);
  assert.equal(frozen.sha256,applied.sha256);
  assert.throws(()=>first.write('fixture',command),/maintenance/);
  assert.throws(()=>first.setFrozen(false,applied.revision,applied.sha256),/Stale/);
  const reopened=openLeaveCheckpoint(path);
  t.after(()=>reopened.close());
  assert.deepEqual(reopened.status(),frozen);
  const backup=join(dir,'snapshot.sqlite');
  assert.deepEqual(reopened.snapshot(backup,frozen.revision,frozen.sha256),frozen);
  assert.throws(()=>reopened.snapshot(backup,frozen.revision,frozen.sha256),{code:'EEXIST'});
  const restored=openLeaveCheckpoint(backup,undefined,{readOnly:true});
  try {assert.deepEqual(restored.status(),frozen);}finally{restored.close();}
  reopened.setFrozen(false,frozen.revision,frozen.sha256);
  const thawed=reopened.status();
  assert.deepEqual(first.write('fixture',command),{replayed:true,result:original.result});
  assert.deepEqual(first.status(),thawed);
  assert.throws(()=>first.write('fixture',s=>{s.receipts.length=0;throw Error('fixture failure');}),/fixture failure/);
  assert.deepEqual(first.status(),thawed);
});

test('missing, symlinked, permissive, wrong roster and tampered checkpoints fail closed',t=>{
  const {dir,path}=fixture(t);
  assert.throws(()=>openLeaveCheckpoint(path),{code:'ENOENT'});
  assert.throws(()=>initializeLeaveCheckpoint(path,{state:state(),source:{kind:'unreviewed'}}),/Reviewed/);
  initializeLeaveCheckpoint(path,{state:state(),source});
  assert.throws(()=>openLeaveCheckpoint(path,{accounts:['unexpected'],reviewer:'unexpected'}),/roster/);
  chmodSync(path,0o644);assert.throws(()=>openLeaveCheckpoint(path),/Private/);chmodSync(path,0o600);
  const link=join(dir,'link.sqlite');symlinkSync(path,link);assert.throws(()=>openLeaveCheckpoint(link),/Private/);
  const db=new DatabaseSync(path);
  try{db.exec("UPDATE checkpoint SET state='{}' WHERE id=1");}finally{db.close();}
  assert.throws(()=>openLeaveCheckpoint(path),/digest mismatch/);
});
