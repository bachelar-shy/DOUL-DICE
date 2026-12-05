// Synthetic snapshot import only. Production credentials, tokens, operating
// databases and nonempty target schemas are explicitly out of scope.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {verifyAttachmentSnapshot} from '../../services/attachment-integrity.mjs';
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
export async function importSyntheticFixture(snapshot,pool,{confirmedSynthetic=false}={}){
 if(!confirmedSynthetic)throw Error('Explicit synthetic fixture confirmation required');
 const db=new DatabaseSync(snapshot,{readOnly:true});let c;
 try{
  if(db.prepare('PRAGMA user_version').get().user_version!==16||db.prepare("SELECT value FROM dice_meta WHERE key='mode'").get()?.value!=='fixture')throw Error('Only schema-16 synthetic fixtures can be imported');
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Source snapshot integrity failed');
  if(db.prepare('SELECT count(*) n FROM credentials').get().n)throw Error('Credential-bearing snapshots are not supported');
  verifyAttachmentSnapshot(db);
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(x=>x.name).filter(n=>!excluded.has(n));
  const seq=new Map(db.prepare('SELECT name,seq FROM sqlite_sequence').all().map(r=>[r.name,r.seq]));
  const deps=new Map(tables.map(n=>[n,new Set(db.prepare('PRAGMA foreign_key_list('+ident(n)+')').all().map(r=>r.table).filter(p=>p!==n&&tables.includes(p)))]));
  const ordered=[],todo=new Set(tables);
  while(todo.size){const next=[...todo].filter(t=>[...deps.get(t)].every(d=>!todo.has(d)));if(!next.length)throw Error('Unexpected source FK cycle');for(const t of next){ordered.push(t);todo.delete(t)}}
  c=await pool.connect();await c.query('BEGIN');
  if((await c.query("SELECT value FROM dice_meta WHERE key='core_schema'")).rows[0]?.value!=='18')throw Error('Target schema-18 required');
  for(const t of [...ordered,'auth_sessions','credentials','dice_core_stream','dice_presence','dice_typing']){
   if(Number((await c.query('SELECT count(*) n FROM '+ident(t))).rows[0].n)!==0)throw Error('Target must be an empty disposable schema: '+t);
  }
  const ledger=[];
  for(const table of ordered){
   const cols=db.prepare('PRAGMA table_info('+ident(table)+')').all().map(x=>x.name);
   const pgcols=(await c.query("SELECT column_name,data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",[table])).rows;
   if(cols.length!==pgcols.length||cols.some(n=>!pgcols.some(p=>p.column_name===n)))throw Error('Unexpected schema difference: '+table);
   const types=new Map(pgcols.map(x=>[x.column_name,x.data_type]));
   let source=db.prepare('SELECT * FROM '+ident(table)+(cols.includes('seq')?' ORDER BY seq':'')).all();
   if(table==='departments'){
    const pending=[...source],seen=new Set(),orderedRows=[];
    while(pending.length){const i=pending.findIndex(r=>r.parent_id===null||seen.has(r.parent_id));if(i<0)throw Error('Invalid department tree');const [r]=pending.splice(i,1);orderedRows.push(r);seen.add(r.id)}source=orderedRows;
   }
   const put='INSERT INTO '+ident(table)+'('+cols.map(ident).join(',')+') VALUES('+cols.map((_,i)=>'$'+(i+1)).join(',')+')'+(table==='member_epochs'?' ON CONFLICT(room_id,user_id) DO UPDATE SET epoch=excluded.epoch':'');
   for(const r of source)await c.query(put,cols.map(n=>r[n] instanceof Uint8Array?Buffer.from(r[n]):r[n]));
   if(seq.has(table)){
    const identityColumn=table==='room_events'?'event_seq':'seq';
    if(!cols.includes(identityColumn))throw Error('Unknown identity column: '+table);
    const sequence=(await c.query('SELECT pg_get_serial_sequence($1,$2) AS name',[table,identityColumn])).rows[0].name;
    if(!sequence)throw Error('Missing identity sequence: '+table);
    const max=source.reduce((n,r)=>Math.max(n,Number(r[identityColumn])),0),last=Math.max(max,seq.get(table));
    await c.query('SELECT setval($1::regclass,$2,$3)',[sequence,Math.max(1,last),last>0]);
   }
   const normalize=(r,pg)=>Object.fromEntries(cols.map(n=>{
    const v=r[n];if(v===null)return [n,null];
    if(types.get(n)==='bigint'){const x=Number(v);if(!Number.isSafeInteger(x))throw Error('Unsafe integer: '+table);return [n,x]}
    if(types.get(n)==='jsonb')return [n,pg?v:JSON.parse(v)];
    return [n,v];
   }));
   const actual=(await c.query('SELECT * FROM '+ident(table))).rows;
   const expectedHash=digest(source.map(r=>normalize(r,false))),actualHash=digest(actual.map(r=>normalize(r,true)));
   if(source.length!==actual.length||expectedHash!==actualHash)throw Error('Row parity failed: '+table);
   ledger.push({table,rows:source.length,sha256:expectedHash});
  }
  await c.query('COMMIT');
  return {tables:ledger.length,rows:ledger.reduce((n,t)=>n+t.rows,0),populated:ledger.filter(t=>t.rows).length,ledger,excluded:[...excluded]};
 }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});throw e}
 finally{c?.release();db.close()}
}
