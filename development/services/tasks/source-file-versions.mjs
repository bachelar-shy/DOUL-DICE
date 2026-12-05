import {taskAttachmentVersions} from '../postgres-messages.mjs';
// Source identity remains (message, part) and the captured content version.
// Never accept attachment hash or filename from the task client.
async function accessible(c,actor,source,expectedRevision){
 try{return await taskAttachmentVersions(c,source.roomId,actor,source.messageId,{expectedRevision})}
 catch(e){if([403,404,409].includes(e.status))return null;throw e}
}
export async function captureSourceFiles(c,itemId,actor,source,assignee=null){
 const files=await accessible(c,actor,source,source.revision);
 if(!files)return;
 if(assignee&&await accessible(c,assignee,source,source.revision)===null)return;
 for(const f of files)await c.query('INSERT INTO dice_tasks.source_files(item_id,message_id,part,sha256,size,filename,mime) VALUES($1,$2,$3,$4,$5,$6,$7)',[itemId,source.messageId,f.part,f.sha256,f.size,f.filename,f.mime]);
}
export async function sourceFileVersions(c,itemId,actor,sources){
 if(!sources.length)return [];
 const {rows:pinned}=await c.query('SELECT message_id,part,sha256,size,filename,mime FROM dice_tasks.source_files WHERE item_id=$1 ORDER BY message_id,part',[itemId]);
 const out=[];
 for(const s of sources){
  const refs=pinned.filter(r=>r.message_id===s.messageId);if(!refs.length)continue;
  const current=await accessible(c,actor,s);if(!current)continue;
  for(const ref of refs){
   const f=current.find(x=>x.part===ref.part);
   if(!f||f.sha256!==ref.sha256||f.size!==Number(ref.size)||f.filename!==ref.filename||f.mime!==ref.mime)continue;
   out.push({roomId:s.roomId,messageId:s.messageId,message_revision:s.revision,part:f.part,sha256:f.sha256,size:f.size,filename:f.filename,mime:f.mime,provenance:'observed_attachment_version'});
  }
 }
 return out
}
