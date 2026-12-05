// SQLite attachment inventory shared by binary delivery, text previews and snapshot checks.
import {createHash} from 'node:crypto';

const unavailable=()=>Object.assign(new Error('Attachment unavailable'),{status:409});

function checkedContent(row){
 if(!(row.content instanceof Uint8Array)||!Number.isSafeInteger(row.size)||row.size<=0||row.content.byteLength!==row.size)throw unavailable();
 if(createHash('sha256').update(row.content).digest('hex')!==row.sha256)throw unavailable();
 return row;
}

// The inventory records independently expected metadata, including zero attachments.
// Legacy snapshots are observations of surviving data, not proof of historical completeness.
const present=db=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='attachment_inventory'").get();
const meta=row=>({part:row.part,filename:row.filename,mime:row.mime,size:row.size,sha256:row.sha256});
function rowsFor(db,id){
 const first=db.prepare('SELECT 0 AS part,filename,mime,size,sha256 FROM message_attachments WHERE message_id=?').get(id);
 const extra=db.prepare('SELECT part,filename,mime,size,sha256 FROM attachment_parts WHERE message_id=? ORDER BY part').all(id);
 return [...(first?[first]:[]),...extra].map(meta);
}
function expected(db,id){
 const row=db.prepare('SELECT expected_json FROM attachment_inventory WHERE message_id=?').get(id);
 if(!row)throw unavailable();
 let a;try{a=JSON.parse(row.expected_json)}catch{throw unavailable()}
 if(!Array.isArray(a)||a.length>5||!a.every((x,i)=>x&&x.part===i&&typeof x.filename==='string'&&typeof x.mime==='string'&&Number.isSafeInteger(x.size)&&x.size>0&&/^[a-f0-9]{64}$/.test(x.sha256)))throw unavailable();
 return a.map(meta);
}
export function initializeAttachmentInventory(db,legacy,{ownTransaction=true}={}){
 if(!legacy){
  if(!present(db)||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='attachment_inventory_on_message'").get())throw Error('Attachment inventory missing from schema 16');
  return;
 }
 // Refuse known-corrupt legacy content before creating the expected-list baseline.
 if(ownTransaction)db.exec('BEGIN IMMEDIATE');
 try{
  verifyAttachmentSnapshot(db);
  db.exec(`CREATE TABLE attachment_inventory(message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,expected_json TEXT NOT NULL,provenance TEXT NOT NULL CHECK(provenance IN ('legacy_observed','captured')));
  CREATE TRIGGER attachment_inventory_on_message AFTER INSERT ON messages BEGIN INSERT INTO attachment_inventory VALUES(NEW.id,'[]','captured'); END;`);
  const put=db.prepare("INSERT INTO attachment_inventory VALUES(?,?,'legacy_observed')");
  for(const row of db.prepare('SELECT id FROM messages').iterate())put.run(row.id,JSON.stringify(rowsFor(db,row.id)));
  if(ownTransaction){db.exec('PRAGMA user_version=16');db.exec('COMMIT')}
 }catch(e){if(ownTransaction)db.exec('ROLLBACK');throw e}
}
export function recordAttachmentInventory(db,id,files){
 const a=files.map((f,part)=>meta({...f,part}));
 const r=db.prepare("UPDATE attachment_inventory SET expected_json=?,provenance='captured' WHERE message_id=?").run(JSON.stringify(a),id);
 if(r.changes!==1)throw unavailable();
}
export function copyAttachmentInventory(db,id,source){
 const a=expected(db,source);
 const r=db.prepare("UPDATE attachment_inventory SET expected_json=?,provenance='captured' WHERE message_id=?").run(JSON.stringify(a),id);
 if(r.changes!==1)throw unavailable();
}
function checkExpected(db,id){
 if(!present(db))throw unavailable();
 if(JSON.stringify(rowsFor(db,id))!==JSON.stringify(expected(db,id)))throw unavailable();
}
export function readStoredAttachment(db,id,part){
 const row=part===0
  ? db.prepare('SELECT * FROM message_attachments WHERE message_id=?').get(id)
  : db.prepare('SELECT * FROM attachment_parts WHERE message_id=? AND part=?').get(id,part);
 if(!present(db))throw unavailable();
 {
  const want=expected(db,id)[part];
  if(!want){if(row)throw unavailable();return null}
  if(!row||JSON.stringify(meta({...row,part}))!==JSON.stringify(want))throw unavailable();
 }
 if(!row)return null;
 if(part>0){
  const primary=db.prepare('SELECT 1 FROM message_attachments WHERE message_id=?').get(id);
  const prefix=db.prepare("SELECT COUNT(*) AS n FROM attachment_parts WHERE message_id=? AND part BETWEEN 1 AND ? AND typeof(part)='integer'").get(id,part);
  if(!primary||prefix.n!==part)throw unavailable();
 }
 return checkedContent(row);
}

export function verifyForwardedAttachments(db,id){
 checkExpected(db,id);
 const primary=db.prepare('SELECT * FROM message_attachments WHERE message_id=?').get(id);
 if(primary)checkedContent(primary);
 let expectedPart=1;
 for(const row of db.prepare('SELECT * FROM attachment_parts WHERE message_id=? ORDER BY part').iterate(id)){
  if(!primary||row.part!==expectedPart||expectedPart>4)throw unavailable();
  checkedContent(row);
  expectedPart++;
 }
}

export function verifyAttachmentSnapshot(db){
 const tableExists=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?");
 const hasPrimary=tableExists.get('message_attachments');
 const hasParts=tableExists.get('attachment_parts');
 const assuranceError=()=>new Error('Snapshot attachment inventory failed');
 try{
  const version=db.prepare('PRAGMA user_version').get().user_version;
  if(version>=16&&!present(db))throw assuranceError();
  if(present(db)){
   if(db.prepare('SELECT 1 FROM messages m LEFT JOIN attachment_inventory i ON i.message_id=m.id WHERE i.message_id IS NULL LIMIT 1').get())throw assuranceError();
   for(const row of db.prepare('SELECT message_id FROM attachment_inventory').iterate())checkExpected(db,row.message_id);
  }
  if(hasPrimary)for(const row of db.prepare('SELECT content,size,sha256 FROM message_attachments').iterate())checkedContent(row);
  if(!hasParts)return;
  if(!hasPrimary){
   if(db.prepare('SELECT 1 FROM attachment_parts LIMIT 1').get())throw assuranceError();
   return;
  }
  const invalidPart=db.prepare(`SELECT 1 FROM attachment_parts p
   LEFT JOIN message_attachments first ON first.message_id=p.message_id
   WHERE first.message_id IS NULL OR typeof(p.part)<>'integer' OR p.part NOT BETWEEN 1 AND 4
    OR (p.part>1 AND NOT EXISTS (
     SELECT 1 FROM attachment_parts prev WHERE prev.message_id=p.message_id AND prev.part=p.part-1
    ))
   LIMIT 1`).get();
  if(invalidPart)throw assuranceError();
  for(const row of db.prepare('SELECT content,size,sha256 FROM attachment_parts').iterate())checkedContent(row);
 }catch(error){
  if(error.status!==409)throw error;
  throw assuranceError();
 }
}
