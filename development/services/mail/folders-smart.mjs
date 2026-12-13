import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,denied,missing,conflict,fail,uuid,rev,str,choice,bool} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
export async function foldersSmartReady(c){return !!(await one(c,"SELECT to_regclass('dice_mail.custom_folders') IS NOT NULL AS ok")).ok}
const folderDto=r=>({id:r.id,parentId:r.parent_id,name:r.name,position:r.position,active:r.active,revision:Number(r.revision)});
const prefsDto=r=>({enabled:r?.enabled??false,revision:Number(r?.revision??0)});
const classDto=r=>({bucket:r?.bucket??'priority',basis:r?.basis??'default',revision:Number(r?.revision??0)});
async function pref(c,mb,user){return one(c,'SELECT * FROM dice_mail.smart_preferences WHERE mailbox_id=$1 AND user_id=$2',[mb,user])}
async function classification(c,mb,user,id){return one(c,'SELECT * FROM dice_mail.smart_classifications WHERE mailbox_id=$1 AND user_id=$2 AND message_id=$3',[mb,user,id])}
export async function classifyIncoming(c,mb,id,sender){
 if(!await foldersSmartReady(c)||!(await pref(c,mb.id,mb.owner_id))?.enabled)return 'priority';
 const rule=await one(c,'SELECT bucket,explicit FROM dice_mail.smart_sender_rules WHERE mailbox_id=$1 AND user_id=$2 AND sender_key=$3',[mb.id,mb.owner_id,sender.toLowerCase()]);
 // Unknown senders default to priority: do not suppress unclassified obligations.
 const bucket=rule?.bucket??'priority',basis=rule?rule.explicit?'sender_rule':'history':'default';
 await c.query('INSERT INTO dice_mail.smart_classifications(mailbox_id,user_id,message_id,bucket,basis) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[mb.id,mb.owner_id,id,bucket,basis]);return bucket
}
export async function notificationAllowedBySmart(c,mb,id){
 if(!await foldersSmartReady(c)||!(await pref(c,mb.id,mb.owner_id))?.enabled)return true;
 return (await classification(c,mb.id,mb.owner_id,id))?.bucket!=='other'
}
export function createFoldersSmart(pool,{account,mailbox,message,version,command,bump}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function access(c,actor,id,write=false){await account(c,actor);if(!await foldersSmartReady(c))throw fail(503,'Folders and Smart Inbox unavailable');const mb=await mailbox(c,id,actor,'read',write);await account(c,mb.owner_id);return mb}
 async function ownFolder(c,actor,mb,id){const r=await one(c,'SELECT * FROM dice_mail.custom_folders WHERE mailbox_id=$1 AND user_id=$2 AND id=$3',[mb,actor,uuid(id)]);if(!r)throw missing();return r}
 async function journal(c,mb,actor,op,kind,details){await c.query('INSERT INTO dice_mail.activity(mailbox_id,actor_id,operation_id,kind,details) VALUES($1,$2,$3,$4,$5)',[mb,actor,op,kind,JSON.stringify(details)]);await bump(c,[actor])}
 async function list(c,actor,mb){await access(c,actor,mb);const {rows}=await c.query('SELECT * FROM dice_mail.custom_folders WHERE mailbox_id=$1 AND user_id=$2 AND active ORDER BY position,lower(name),id LIMIT 301',[mb,actor]);if(rows.length>300)throw fail(422,'Too many folders');return {folders:rows.map(folderDto)}}
 async function membership(c,actor,id){const {mb}=await message(c,id,actor);await access(c,actor,mb.id);const r=await one(c,'SELECT * FROM dice_mail.custom_folder_memberships WHERE user_id=$1 AND message_id=$2',[actor,id]);return {messageId:id,folderId:r?.folder_id??null,revision:Number(r?.revision??0)}}
 async function smartView(c,actor,mb){await access(c,actor,mb);const p=prefsDto(await pref(c,mb,actor));const {rows:[counts]}=await c.query("SELECT count(*) FILTER(WHERE NOT m.is_read AND COALESCE(s.bucket,'priority')='priority')::int AS priority_unread,count(*) FILTER(WHERE NOT m.is_read AND s.bucket='other')::int AS other_unread FROM dice_mail.messages m LEFT JOIN dice_mail.smart_classifications s ON s.message_id=m.id AND s.user_id=$2 WHERE m.mailbox_id=$1 AND m.folder='inbox'",[mb,actor]);return {...p,priorityUnread:counts.priority_unread,otherUnread:counts.other_unread}}
 async function msgClass(c,actor,id){const {mb}=await message(c,id,actor);await access(c,actor,mb.id);return classDto(await classification(c,mb.id,actor,id))}
 return {
  listFolders:(actor,mb)=>tx(c=>list(c,actor,mb)),
  setFolder:(actor,mb,id,input,op)=>tx(c=>command(c,actor,op,'folder.set',[mb,id,input],async key=>{
   await access(c,actor,mb,true);const old=id?await ownFolder(c,actor,mb,id):null,active=bool(input.active);
   if(rev(input.expectedRevision,0)!==Number(old?.revision??0)||!old&&!active||old&&!old.active)throw conflict();
   if(!active){
    if(await one(c,'SELECT 1 FROM dice_mail.custom_folders WHERE parent_id=$1 AND active',[id])||await one(c,'SELECT 1 FROM dice_mail.custom_folder_memberships WHERE folder_id=$1',[id]))throw fail(422,'Move contents and subfolders before removing folder');
   }
   const name=active?str(input.name,100).normalize('NFKC').trim():old.name,parent=active?(input.parentId==null?null:uuid(input.parentId)):old.parent_id,position=active?input.position??old?.position??0:old.position;
   if(!Number.isInteger(position)||position<0||position>100000)throw bad();
   const {rows}=await c.query('SELECT * FROM dice_mail.custom_folders WHERE mailbox_id=$1 AND user_id=$2 AND active LIMIT 301',[mb,actor]);if(rows.length>300||!old&&rows.length>=300)throw fail(422,'Folder limit');
   const map=new Map(rows.map(r=>[r.id,r.parent_id]));
   if(parent!==null&&!map.has(parent))throw missing();if(active){
    const token=id??'new';map.set(token,parent);for(const f of map.keys()){let ptr=f,depth=0;const seen=new Set();while(ptr!==null){if(seen.has(ptr)||++depth>8)throw bad('Invalid folder hierarchy');seen.add(ptr);if(!map.has(ptr))throw missing();ptr=map.get(ptr)}}
   }
   let r;try{r=old?await one(c,'UPDATE dice_mail.custom_folders SET parent_id=$2,name=$3,position=$4,active=$5,revision=revision+1 WHERE id=$1 RETURNING *',[id,parent,name,position,active]):await one(c,'INSERT INTO dice_mail.custom_folders(mailbox_id,user_id,parent_id,name,position) VALUES($1,$2,$3,$4,$5) RETURNING *',[mb,actor,parent,name,position])}catch(e){if(e.code==='23505')throw conflict();throw e}
   await journal(c,mb,actor,key,'mail.personal_folder_changed',{before:old?folderDto(old):null,after:folderDto(r)});return {ref:{id:r.id},value:folderDto(r)}
  },async ref=>{await access(c,actor,mb);return folderDto(await ownFolder(c,actor,mb,ref.id))})),
  getMembership:(actor,id)=>tx(c=>membership(c,actor,id)),
  moveMessage:(actor,id,input,op)=>tx(c=>command(c,actor,op,'folder.move',[id,input],async key=>{
   const {mb,m}=await message(c,id,actor,'read',true);await access(c,actor,mb.id);if(['trash','spam'].includes(m.folder))throw fail(422,'Restore message before filing');
   const old=await membership(c,actor,id),folderId=input.folderId==null?null:uuid(input.folderId);
   if(rev(input.expectedRevision,0)!==old.revision||folderId===old.folderId)throw conflict();
   if(folderId&&!(await ownFolder(c,actor,mb.id,folderId)).active)throw missing();
   const r=await one(c,'INSERT INTO dice_mail.custom_folder_memberships(mailbox_id,user_id,message_id,folder_id) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,message_id) DO UPDATE SET folder_id=EXCLUDED.folder_id,revision=dice_mail.custom_folder_memberships.revision+1 RETURNING *',[mb.id,actor,id,folderId]);
   const value={messageId:id,folderId:r.folder_id,revision:Number(r.revision)};await journal(c,mb.id,actor,key,'mail.personal_folder_membership',{before:old,after:value});return {ref:{id},value}
  },ref=>membership(c,actor,ref.id))),
  getSmart:(actor,mb)=>tx(c=>smartView(c,actor,mb)),
  setSmart:(actor,mb,input,op)=>tx(c=>command(c,actor,op,'smart.preferences',[mb,input],async key=>{
   await access(c,actor,mb,true);const old=prefsDto(await pref(c,mb,actor));if(rev(input.expectedRevision,0)!==old.revision)throw conflict();const enabled=bool(input.enabled);
   const r=await one(c,'INSERT INTO dice_mail.smart_preferences(mailbox_id,user_id,enabled) VALUES($1,$2,$3) ON CONFLICT(mailbox_id,user_id) DO UPDATE SET enabled=EXCLUDED.enabled,revision=dice_mail.smart_preferences.revision+1 RETURNING *',[mb,actor,enabled]);
   await journal(c,mb,actor,key,'mail.smart_preferences',{before:old,after:prefsDto(r)});return {ref:{mb},value:await smartView(c,actor,mb)}
  },ref=>smartView(c,actor,ref.mb))),
  getClassification:(actor,id)=>tx(c=>msgClass(c,actor,id)),
  classify:(actor,id,input,op)=>tx(c=>command(c,actor,op,'smart.classify',[id,input],async key=>{
   const {mb,m}=await message(c,id,actor,'read',true);await access(c,actor,mb.id);if(m.folder!=='inbox'||!(await pref(c,mb.id,actor))?.enabled)throw conflict();
   const old=await msgClass(c,actor,id);if(rev(input.expectedRevision,0)!==old.revision)throw conflict();const bucket=choice(input.bucket,['priority','other']),always=bool(input.always);
   const v=await version(c,id),sender=v.sender_address.toLowerCase();
   const r=await one(c,"INSERT INTO dice_mail.smart_classifications(mailbox_id,user_id,message_id,bucket,basis) VALUES($1,$2,$3,$4,'manual') ON CONFLICT(user_id,message_id) DO UPDATE SET bucket=EXCLUDED.bucket,basis='manual',revision=dice_mail.smart_classifications.revision+1 RETURNING *",[mb.id,actor,id,bucket]);
   // A single move becomes a conservative last-action hint unless an explicit rule exists.
   await c.query('INSERT INTO dice_mail.smart_sender_rules(mailbox_id,user_id,sender_key,bucket,explicit) VALUES($1,$2,$3,$4,$5) ON CONFLICT(mailbox_id,user_id,sender_key) DO UPDATE SET bucket=EXCLUDED.bucket,explicit=EXCLUDED.explicit,revision=dice_mail.smart_sender_rules.revision+1 WHERE EXCLUDED.explicit OR NOT dice_mail.smart_sender_rules.explicit',[mb.id,actor,sender,bucket,always]);
   await journal(c,mb.id,actor,key,'mail.smart_classified',{messageId:id,before:old,after:classDto(r),always});return {ref:{id},value:classDto(r)}
  },ref=>msgClass(c,actor,ref.id)))
 }
}
