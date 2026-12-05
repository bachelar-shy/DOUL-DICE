// Authorized legacy cutover from a verified, closed SQLite snapshot.
// Credentials stay in a dedicated local identity-only database. Application
// rows are copied into a new persistent PostgreSQL database, never the trial.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {copyFileSync,chmodSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {verifyAttachmentSnapshot,initializeAttachmentInventory} from '../../services/attachment-integrity.mjs';
const excluded=new Set(['credentials','auth_sessions','dice_meta']);
const ident=s=>{if(!/^[a-z_][a-z0-9_]*$/.test(s))throw Error('Unknown schema identifier');return '"'+s+'"'};
const hash=x=>createHash('sha256').update(x).digest('hex');
function canonical(v){
 if(v instanceof Uint8Array)return ['bytes',hash(Buffer.from(v)),v.length];
 if(Array.isArray(v))return v.map(canonical);
 if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
 return v;
}
const digest=rows=>hash(JSON.stringify(rows.map(x=>JSON.stringify(canonical(x))).sort()));
function check(db){
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Source snapshot integrity failed');
 verifyAttachmentSnapshot(db);
}
function count(db,t){return db.prepare('SELECT count(*) n FROM '+ident(t)).get().n}
export function prepareExistingSnapshot({source,manifest,working,identity}){
 if(existsSync(working)||existsSync(identity))throw Error('Migration target already exists');
 const proof=JSON.parse(readFileSync(manifest,'utf8'));
 if(hash(readFileSync(source))!==proof.sha256||proof.schema!==15||!['fixture','pilot'].includes(proof.mode))throw Error('Verified schema-15 snapshot required');
 copyFileSync(source,working);chmodSync(working,0o600);
 const db=new DatabaseSync(working);
 let auth;
 try{
  check(db);db.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE');
  try{
   initializeAttachmentInventory(db,true,{ownTransaction:false});
   db.exec(`CREATE TABLE member_epochs(room_id TEXT NOT NULL,user_id TEXT NOT NULL,epoch TEXT NOT NULL,PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id) ON DELETE CASCADE);
     INSERT INTO member_epochs SELECT room_id,user_id,lower(hex(randomblob(16))) FROM members;
     CREATE TRIGGER member_epoch_created AFTER INSERT ON members BEGIN INSERT INTO member_epochs VALUES(NEW.room_id,NEW.user_id,lower(hex(randomblob(16)))); END;
     PRAGMA user_version=16; COMMIT;`);
  }catch(e){db.exec('ROLLBACK');throw e}
  check(db);
  // Copy only tables required by the existing identity verifier, without
  // exposing password material in stdout or reports.
  auth=new DatabaseSync(identity);chmodSync(identity,0o600);
  auth.exec("PRAGMA foreign_keys=ON; CREATE TABLE dice_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO dice_meta VALUES('mode','pilot'),('identity_only','1')");
  const tables=['users','departments','employee_profiles','credentials'];
  auth.prepare('ATTACH DATABASE ? AS old').run(working);
  auth.exec('BEGIN IMMEDIATE');
  try{
   for(const t of tables){
    const ddl=db.prepare("SELECT sql FROM sqlite_master WHERE name=? AND type='table'").get(t)?.sql;
    if(!ddl)throw Error('Identity schema missing '+t);
    auth.exec(ddl);
    auth.exec('INSERT INTO '+ident(t)+' SELECT * FROM old.'+ident(t));
   }
   auth.exec('COMMIT');
  }catch(e){auth.exec('ROLLBACK');throw e}
  auth.exec('DETACH DATABASE old');
  if(auth.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||auth.prepare('PRAGMA foreign_key_check').all().length)throw Error('Identity copy integrity failed');
  for(const t of tables){
   if(count(db,t)!==count(auth,t)||digest(db.prepare('SELECT * FROM '+ident(t)).all())!==digest(auth.prepare('SELECT * FROM '+ident(t)).all()))throw Error('Identity copy mismatch '+t);
  }
  return {accounts:count(db,'users'),password_accounts:count(db,'credentials'),profiles:count(db,'employee_profiles'),identity_rows_verified:true,old_sessions_not_copied:true,legacy_schema:15,working_schema:16};
 }finally{auth?.close();db.close()}
}
export async function importExistingSnapshot(snapshot,pool){
 const db=new DatabaseSync(snapshot,{readOnly:true});let c;
 try{
  if(db.prepare('PRAGMA user_version').get().user_version!==16)throw Error('Verified upgraded source required');
  check(db);
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(x=>x.name).filter(n=>!excluded.has(n));
  const seq=new Map(db.prepare('SELECT name,seq FROM sqlite_sequence').all().map(r=>[r.name,r.seq]));
  const deps=new Map(tables.map(n=>[n,new Set(db.prepare('PRAGMA foreign_key_list('+ident(n)+')').all().map(r=>r.table).filter(p=>p!==n&&tables.includes(p)))]));
  const ordered=[],todo=new Set(tables);
  while(todo.size){const next=[...todo].filter(t=>[...deps.get(t)].every(d=>!todo.has(d)));if(!next.length)throw Error('Unexpected source FK cycle');for(const t of next){ordered.push(t);todo.delete(t)}}
  c=await pool.connect();await c.query('BEGIN');
  if((await c.query("SELECT value FROM dice_meta WHERE key='core_schema'")).rows[0]?.value!=='18')throw Error('Target schema-18 required');
  for(const t of [...ordered,'auth_sessions','credentials','dice_core_stream','dice_presence','dice_typing'])if(Number((await c.query('SELECT count(*) n FROM '+ident(t))).rows[0].n)!==0)throw Error('Target not empty: '+t);
  const ledger=[];
  for(const table of ordered){
   const cols=db.prepare('PRAGMA table_info('+ident(table)+')').all().map(x=>x.name);
   const pgcols=(await c.query("SELECT column_name,data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",[table])).rows;
   if(cols.length!==pgcols.length||cols.some(n=>!pgcols.some(p=>p.column_name===n)))throw Error('Unexpected schema difference: '+table);
   const types=new Map(pgcols.map(x=>[x.column_name,x.data_type]));
   let source=db.prepare('SELECT * FROM '+ident(table)+(cols.includes('seq')?' ORDER BY seq':'')).all();
   if(table==='departments'){
    const pending=[...source],seen=new Set(),sorted=[];
    while(pending.length){const i=pending.findIndex(r=>r.parent_id===null||seen.has(r.parent_id));if(i<0)throw Error('Invalid department tree');const [r]=pending.splice(i,1);sorted.push(r);seen.add(r.id)}source=sorted;
   }
   const put='INSERT INTO '+ident(table)+'('+cols.map(ident).join(',')+') VALUES('+cols.map((_,i)=>'$'+(i+1)).join(',')+')'+(table==='member_epochs'?' ON CONFLICT(room_id,user_id) DO UPDATE SET epoch=excluded.epoch':'');
   for(const r of source)await c.query(put,cols.map(n=>r[n] instanceof Uint8Array?Buffer.from(r[n]):r[n]));
   if(seq.has(table)){
    const col=table==='room_events'?'event_seq':'seq';
    if(!cols.includes(col))throw Error('Unknown identity column');
    const sequence=(await c.query('SELECT pg_get_serial_sequence($1,$2) AS name',[table,col])).rows[0].name;
    if(!sequence)throw Error('Missing identity sequence');
    const last=Math.max(source.reduce((n,r)=>Math.max(n,Number(r[col])),0),seq.get(table));
    await c.query('SELECT setval($1::regclass,$2,$3)',[sequence,Math.max(1,last),last>0]);
   }
   const normalize=(r,pg)=>Object.fromEntries(cols.map(n=>{
    const v=r[n];if(v===null)return [n,null];
    if(types.get(n)==='bigint'){const x=Number(v);if(!Number.isSafeInteger(x))throw Error('Unsafe integer');return [n,x]}
    if(types.get(n)==='jsonb')return [n,pg?v:JSON.parse(v)];
    return [n,v]
   }));
   const actual=(await c.query('SELECT * FROM '+ident(table))).rows;
   if(source.length!==actual.length||digest(source.map(r=>normalize(r,false)))!==digest(actual.map(r=>normalize(r,true))))throw Error('Row parity failed: '+table);
   ledger.push({table,rows:source.length,verified:true});
  }
  await c.query("INSERT INTO dice_meta VALUES('legacy_migration','verified-schema15')");
  await c.query('COMMIT');
  return {tables:ledger.length,rows:ledger.reduce((n,t)=>n+t.rows,0),ledger,all_table_values_verified:true};
 }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});throw e}
 finally{c?.release();db.close()}
}
