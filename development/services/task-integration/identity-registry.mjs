import {createIdentityLinks} from '../doul-auth-links.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const denied=()=>fail(403,'Account link unavailable');
const same=(a,b)=>a===b;
const now=()=>new Date().toISOString();
// Persistent, explicitly approved identity links. This module accepts only
// server-side calls. It has no employee-name matching and no public routes.
export function createIdentityRegistry({db,issuer,authorizeAdmin,checkAccounts}={}){
 if(typeof authorizeAdmin!=='function'||typeof checkAccounts!=='function'||!db)throw Error('Identity registry configuration required');
 createIdentityLinks({issuer,rows:[]});
 db.exec(`
 CREATE TABLE IF NOT EXISTS doul_identity_links(
   issuer TEXT NOT NULL,subject TEXT NOT NULL,dice_id TEXT NOT NULL UNIQUE,
   task_id TEXT UNIQUE,enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),
   task_enabled INTEGER NOT NULL CHECK(task_enabled IN(0,1)),
   revision INTEGER NOT NULL CHECK(revision>0),updated_at TEXT NOT NULL,
   PRIMARY KEY(issuer,subject),CHECK(task_enabled=0 OR task_id IS NOT NULL));
 CREATE TABLE IF NOT EXISTS doul_identity_audit(
   seq INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT NOT NULL,action TEXT NOT NULL,
   issuer TEXT NOT NULL,subject TEXT NOT NULL,dice_id TEXT NOT NULL,
   revision INTEGER NOT NULL,created_at TEXT NOT NULL);
 `);
 const fromRow=r=>r?{issuer:r.issuer,subject:r.subject,diceId:r.dice_id,taskId:r.task_id,enabled:!!r.enabled,taskEnabled:!!r.task_enabled,revision:r.revision}:null;
 const row=subject=>fromRow(db.prepare('SELECT * FROM doul_identity_links WHERE issuer=? AND subject=?').get(issuer,subject));
 const byDice=id=>fromRow(db.prepare('SELECT * FROM doul_identity_links WHERE issuer=? AND dice_id=?').get(issuer,id));
 const validate=record=>createIdentityLinks({issuer,rows:[record]});
 const admin=actor=>{if(typeof actor!=='string'||!actor||authorizeAdmin(actor)!==true)throw denied()};
 const audit=(actor,action,r)=>db.prepare('INSERT INTO doul_identity_audit(actor,action,issuer,subject,dice_id,revision,created_at) VALUES(?,?,?,?,?,?,?)').run(actor,action,issuer,r.subject,r.diceId,r.revision,now());
 function approve({actor,record,expectedRevision}={}){
  admin(actor);if(!record||record.issuer!==issuer||!Number.isInteger(expectedRevision)||expectedRevision<0)throw fail(400,'Invalid identity update');
  validate(record);db.exec('BEGIN IMMEDIATE');
  try{
   admin(actor);
   const old=row(record.subject);
   if((old?.revision||0)!==expectedRevision)throw fail(409,'Identity link changed');
   // Never reuse or automatically reassign an existing identity to someone else.
   if(old&&(old.diceId!==record.diceId||(old.taskId!==null&&old.taskId!==record.taskId)))throw fail(409,'Identity reassignment requires separate reviewed migration');
   const existing=byDice(record.diceId);if(existing&&existing.subject!==record.subject)throw fail(409,'Ambiguous identity link');
   if(record.taskId!==null&&db.prepare('SELECT 1 FROM doul_identity_links WHERE task_id=? AND NOT(issuer=? AND subject=?)').get(record.taskId,issuer,record.subject))throw fail(409,'Ambiguous identity link');
   if(record.enabled&&checkAccounts(record,{requireTask:record.taskEnabled})!==true)throw denied();
   const next={...record,revision:expectedRevision+1};
   db.prepare(`INSERT INTO doul_identity_links VALUES(?,?,?,?,?,?,?,?)
     ON CONFLICT(issuer,subject) DO UPDATE SET task_id=excluded.task_id,enabled=excluded.enabled,task_enabled=excluded.task_enabled,revision=excluded.revision,updated_at=excluded.updated_at`).run(issuer,next.subject,next.diceId,next.taskId,Number(next.enabled),Number(next.taskEnabled),next.revision,now());
   audit(actor,old?'updated':'approved',next);db.exec('COMMIT');return Object.freeze(next);
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 function resolveProof(claims,{requireTask=false}={}){
  if(!claims||claims.iss!==issuer||typeof claims.sub!=='string'||typeof requireTask!=='boolean')throw denied();
  const r=row(claims.sub);if(!r)throw denied();
  const identity=validate(r).resolve(claims,{requireTask});
  if(checkAccounts(r,{requireTask})!==true)throw denied();
  return Object.freeze({...identity,issuer,subject:r.subject,linkRevision:r.revision});
 }
 function verifyProof(proof,{requireTask=false}={}){
  if(!proof||proof.issuer!==issuer||!Number.isInteger(proof.linkRevision))throw denied();
  const current=resolveProof({iss:proof.issuer,sub:proof.subject},{requireTask});
  if(!same(current.diceId,proof.diceId)||!same(current.taskId,proof.taskId)||!same(current.linkRevision,proof.linkRevision))throw denied();
  return current;
 }
 return Object.freeze({approve,resolve:(claims,options)=>{const {diceId,taskId}=resolveProof(claims,options);return Object.freeze({diceId,taskId})},resolveProof,verifyProof});
}
