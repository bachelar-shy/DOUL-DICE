import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fsyncSync, linkSync, openSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { requirePrivateReleasePath } from '../../services/private-release-files.mjs';
import { LeaveError } from './domain.mjs';

const hex = /^[0-9a-f]{64}$/;
const digest = value => createHash('sha256').update(value).digest('hex');
const stateLimit = 8 * 1024 * 1024;

function encodeState(state) {
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!record(state) || state.schemaVersion !== 1 ||
      ['employees','schedules','types'].some(k => !record(state[k])) ||
      ['grants','requests','transfers','journal','receipts'].some(k => !Array.isArray(state[k])) ||
      state.receipts.length > 2000) throw Error('Invalid Leave checkpoint state');
  const bytes = JSON.stringify(state);
  if (Buffer.byteLength(bytes) > stateLimit) throw Error('Leave checkpoint exceeds size limit');
  return bytes;
}

function validateSource(source) {
  if (!source || !['reviewed-live-export','verified-seed-only'].includes(source.kind) ||
      !hex.test(source.evidenceSha256) || !hex.test(source.runtimeSha256))
    throw Error('Reviewed Leave checkpoint provenance required');
  return JSON.stringify({kind:source.kind,evidenceSha256:source.evidenceSha256,runtimeSha256:source.runtimeSha256});
}

function dbAt(path,readOnly=false) {
  requirePrivateReleasePath(path,'artifact');
  const db = new DatabaseSync(path,{readOnly});
  try {
    db.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF');
    if(!readOnly)db.exec('PRAGMA synchronous=FULL');
    return db;
  } catch(error) { db.close(); throw error; }
}

export function initializeLeaveCheckpoint(path, { state, source }) {
  const json = encodeState(state);
  const provenance = validateSource(source);
  requirePrivateReleasePath(dirname(path),'directory');
  closeSync(openSync(path, constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW, 0o600));
  const db = dbAt(path);
  try {
    db.exec(`CREATE TABLE checkpoint (
      id INTEGER PRIMARY KEY CHECK (id=1), revision INTEGER NOT NULL CHECK (revision>=0),
      frozen INTEGER NOT NULL CHECK(frozen IN (0,1)), state TEXT NOT NULL,
      digest TEXT NOT NULL, source TEXT NOT NULL
    ) STRICT`);
    db.prepare('INSERT INTO checkpoint VALUES(1,0,1,?,?,?)').run(json,digest(json),provenance);
  } finally { db.close(); }
}

export function openLeaveCheckpoint(path, expected, {readOnly=false}={}) {
  const db = dbAt(path,readOnly);
  function row(){
    const entry = db.prepare('SELECT revision,frozen,state,digest,source FROM checkpoint WHERE id=1').get();
    if (!entry || digest(entry.state)!==entry.digest) throw Error('Leave checkpoint digest mismatch');
    const state = JSON.parse(entry.state), source = JSON.parse(entry.source);
    encodeState(state); validateSource(source);
    if (expected) {
      if (JSON.stringify(Object.keys(state.employees).sort())!==JSON.stringify([...expected.accounts].sort()) ||
          state.employees[expected.reviewer]?.admin!==true ||
          expected.accounts.some(id => {
            const employee=state.employees[id];
            return employee?.active!==true || employee.admin!==(id===expected.reviewer) ||
              employee.approvers?.length!==1 || employee.approvers[0] !== (id===expected.reviewer?expected.alternate:expected.reviewer);
          })) throw Error('Leave checkpoint roster does not match pilot configuration');
    }
    return { ...entry, state, source };
  }
  const summary = ({revision,frozen,digest:sha256,source}) => ({ revision, frozen:!!frozen, sha256, source });
  function change(operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result=operation(row());
      db.exec('COMMIT');
      return result;
    } catch(error){ db.exec('ROLLBACK'); throw error; }
  }
  try {
    if (db.prepare('PRAGMA quick_check').all().some(result=>result.quick_check!=='ok'))
      throw Error('Leave checkpoint physical integrity check failed');
    row();
  } catch(error){ db.close(); throw error; }
  return {
    status:()=>summary(row()),
    setFrozen(frozen, revision, sha256){
      if (typeof frozen!=='boolean' || !Number.isSafeInteger(revision) || revision<0 || !hex.test(sha256))
        throw Error('Exact Leave checkpoint revision and digest required');
      return change(entry=>{
        if (entry.revision!==revision || entry.digest!==sha256) throw Error('Stale Leave checkpoint');
        if (!!entry.frozen===frozen) return summary(entry);
        db.prepare('UPDATE checkpoint SET frozen=?,revision=revision+1 WHERE id=1').run(Number(frozen));
        return summary(row());
      });
    },
    snapshot(destination, revision, sha256){
      const parent=dirname(destination);
      requirePrivateReleasePath(parent,'directory');
      function verify(entry){
        if(!entry.frozen||entry.revision!==revision||entry.sha256!==sha256)throw Error('Frozen Leave checkpoint changed');
      }
      verify(summary(row()));
      const pending=destination+'.'+randomUUID()+'.partial';
      closeSync(openSync(pending,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600));
      try {
        db.prepare('VACUUM INTO ?').run(pending);
        const copy=openLeaveCheckpoint(pending,expected,{readOnly:true});
        try { verify(copy.status()); } finally { copy.close(); }
        verify(summary(row()));
        const fd=openSync(pending,constants.O_RDONLY|constants.O_NOFOLLOW);
        try {fsyncSync(fd);}finally{closeSync(fd);}
        linkSync(pending,destination);
        const dir=openSync(parent,constants.O_RDONLY);
        try {fsyncSync(dir);}finally{closeSync(dir);}
        return summary(row());
      } finally {unlinkSync(pending);}
    },
    read(_tenant, operation){ return operation(row().state); },
    write(_tenant, operation){
      return change(entry=>{
        if (entry.frozen) throw new LeaveError('maintenance',503);
        const result=operation(entry.state);
        if (result && typeof result.then==='function') throw Error('Leave checkpoint callback must be synchronous');
        if (result?.replayed!==true){
          const json=encodeState(entry.state);
          db.prepare('UPDATE checkpoint SET state=?,digest=?,revision=revision+1 WHERE id=1').run(json,digest(json));
        }
        return result;
      });
    },
    close:()=>db.close(),
  };
}
