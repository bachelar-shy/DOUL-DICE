// Preview attachment storage is transactional SQLite BLOB data: same backup/restore.
import {createHash} from 'node:crypto';
import {imageInfo} from './image-preview.mjs';
import {readStoredAttachment,verifyForwardedAttachments,recordAttachmentInventory,copyAttachmentInventory} from './attachment-integrity.mjs';
const fail=(status,message)=>Object.assign(new Error(message),{status});
export const maxAttachmentBytes=5*1024*1024;
export function validateAttachment(a){
  if(!a||typeof a!=='object'||Array.isArray(a)||typeof a.filename!=='string'||typeof a.data!=='string')throw fail(400,'Invalid attachment');
  const filename=a.filename.normalize('NFC').replace(/[\\/\\\\\u0000-\u001f\u007f]/g,'_').trim();
  if(!filename||filename.length>180||filename==='.'||filename==='..')throw fail(400,'Invalid filename');
  if(a.data.length>Math.ceil(maxAttachmentBytes/3)*4)throw fail(413,'Attachment exceeds 5 MB');
  if(!/^[A-Za-z0-9+/]*={0,2}$/.test(a.data)||a.data.length%4!==0)throw fail(400,'Invalid attachment data');
  const bytes=Buffer.from(a.data,'base64');
  if(!bytes.length||bytes.length>maxAttachmentBytes||bytes.toString('base64')!==a.data)throw fail(400,'Invalid attachment data');
  // All downloads use attachment disposition and octet-stream, no executable inline content.
  return {filename,mime:imageInfo(bytes)?.mime||'application/octet-stream',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),bytes};
 }
export function validateAttachmentList(data){
  if(data.attachments!=null&&data.attachment!=null)throw fail(400,'Choose one attachment representation');
  const raw=data.attachments??(data.attachment==null?[]:[data.attachment]);
  if(!Array.isArray(raw)||raw.length>5)throw fail(400,'Select up to five files');
  const files=raw.map(validateAttachment);if(files.reduce((n,a)=>n+a.size,0)>maxAttachmentBytes)throw fail(413,'Total attachments exceed 5 MB');return files
 }
export function createAttachments(db,rooms,social){
 db.exec(`CREATE TABLE IF NOT EXISTS message_attachments(message_id TEXT PRIMARY KEY REFERENCES messages(id),filename TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,sha256 TEXT NOT NULL,content BLOB NOT NULL)`);
 db.exec('CREATE TABLE IF NOT EXISTS attachment_parts(message_id TEXT NOT NULL REFERENCES messages(id),part INTEGER NOT NULL,filename TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,sha256 TEXT NOT NULL,content BLOB NOT NULL,PRIMARY KEY(message_id,part))');
 function insert(id,a){db.prepare('INSERT INTO message_attachments VALUES(?,?,?,?,?,?)').run(id,a.filename,a.mime,a.size,a.sha256,a.bytes)}
 function metadata(id){return db.prepare('SELECT filename,mime,size,sha256 FROM message_attachments WHERE message_id=?').get(id)??null}
 function insertList(id,files){if(files.length)insert(id,files[0]);const stmt=db.prepare('INSERT INTO attachment_parts VALUES(?,?,?,?,?,?,?)');for(let i=1;i<files.length;i++){const a=files[i];stmt.run(id,i,a.filename,a.mime,a.size,a.sha256,a.bytes)}recordAttachmentInventory(db,id,files)}
 function list(id){const a=metadata(id);return a?[{...a,part:0},...db.prepare('SELECT filename,mime,size,sha256,part FROM attachment_parts WHERE message_id=? ORDER BY part').all(id)]:[]}
 function copy(id,source){verifyForwardedAttachments(db,source);db.prepare('INSERT INTO message_attachments SELECT ?,filename,mime,size,sha256,content FROM message_attachments WHERE message_id=?').run(id,source);db.prepare('INSERT INTO attachment_parts SELECT ?,part,filename,mime,size,sha256,content FROM attachment_parts WHERE message_id=?').run(id,source);copyAttachmentInventory(db,id,source)}
 function download(room,user,id,res,raw,preview=false){
  social.active(room,user,id);if(raw!==null&&raw!==undefined&&!/^[0-4]$/.test(raw))throw fail(400,'Invalid attachment part');const part=Number(raw??0);const a=readStoredAttachment(db,id,part);
  if(!a)throw fail(404,'Attachment not found');
  if(preview){const image=imageInfo(a.content);if(!image)throw fail(415,'Image preview unavailable');res.writeHead(200,{'Content-Type':image.mime,'Content-Disposition':'inline','Content-Length':String(a.size),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});res.end(Buffer.from(a.content));return}
  const encoded=encodeURIComponent(a.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
  res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encoded,'Content-Length':String(a.size),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});res.end(Buffer.from(a.content));
 }
 return {validate:validateAttachment,insert,metadata,validateList:validateAttachmentList,insertList,list,copy,download,verify:id=>verifyForwardedAttachments(db,id)};
}
