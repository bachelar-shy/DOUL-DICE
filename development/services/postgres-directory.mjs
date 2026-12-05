import {randomUUID} from 'node:crypto';
import {imageInfo} from './image-preview.mjs';
import {withSecondaryDepartments,lockOrgCapacity} from './postgres-org-data.mjs';
import {readGovernance,projectDirectoryProfile,assertAttachmentRead} from './postgres-admin-governance.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const clean=value=>typeof value==='string'?value.normalize('NFC').trim():null;
const profileSQL=`SELECT u.id,u.name,COALESCE(p.bio,'') AS bio,e.department_id,COALESCE(e.job_title,'') AS job_title,CASE WHEN p.avatar IS NOT NULL THEN p.avatar_updated_at END AS avatar_updated_at FROM users u LEFT JOIN employee_profiles e ON e.user_id=u.id LEFT JOIN personal_profiles p ON p.user_id=u.id WHERE COALESCE(e.enabled,1)=1`;
export function createPostgresDirectory({tx,access,bumpUser,integer,get,active,readFilePart,listRooms}){
 const row=r=>r?{...r,avatar_updated_at:r.avatar_updated_at===null?null:integer(r.avatar_updated_at)}:null;
 async function profile(c,id){const p=row((await c.query(profileSQL+' AND u.id=$1',[id])).rows[0]);return p?(await withSecondaryDepartments(c,[p]))[0]:null}
 async function stars(c,id){return (await c.query('SELECT s.contact_id FROM personal_starred_contacts s LEFT JOIN employee_profiles p ON p.user_id=s.contact_id WHERE s.owner_id=$1 AND COALESCE(p.enabled,1)=1 ORDER BY s.contact_id COLLATE "C"',[id])).rows.map(x=>x.contact_id)}
 async function labels(c,id){const rows=(await c.query('SELECT id,name FROM personal_labels WHERE user_id=$1 ORDER BY name COLLATE "C",id',[id])).rows;
  for(const r of rows)r.rooms=(await c.query('SELECT p.room_id FROM personal_label_rooms p JOIN members m ON m.room_id=p.room_id AND m.user_id=$1 WHERE p.label_id=$2 ORDER BY p.room_id',[id,r.id])).rows.map(x=>x.room_id);
  return rows
 }
 return {
  async me(actor){return tx(async c=>{if(!await profile(c,actor))throw fail(403,'Account unavailable');return {role:'member',capabilities:[],mode:'fixture'}})},
  async profile(actor){return tx(async c=>{const p=await profile(c,actor);if(!p)throw fail(404,'Profile unavailable');return p})},
  async directory(actor){return tx(async c=>{
   await lockOrgCapacity(c);
   const self=await profile(c,actor);if(!self)throw fail(403,'Account unavailable');
   const departments=(await c.query('SELECT id,name,parent_id FROM departments ORDER BY name COLLATE "C",id')).rows;
   const people=await withSecondaryDepartments(c,(await c.query(profileSQL+' AND u.id<>$1 ORDER BY u.name COLLATE "C",u.id',[actor])).rows.map(row));
   const {policy}=await readGovernance(c,{lock:true});return {self,departments,people:people.map(p=>projectDirectoryProfile(p,policy)),starred_contact_ids:await stars(c,actor)}
  })},
  async saveProfile(actor,data){
   if(Object.keys(data).some(k=>!['name','bio','avatar'].includes(k)))throw fail(400,'Invalid profile fields');
   const name=clean(data.name),bio=clean(data.bio);
   if(!name||Array.from(name).length>80||/[\u0000-\u001f\u007f]/.test(name)||bio===null||Array.from(bio).length>280||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(bio))throw fail(400,'Invalid profile fields');
   const changePhoto=Object.hasOwn(data,'avatar');let photo=null,mime=null;
   if(changePhoto&&data.avatar!==null){
    if(typeof data.avatar!=='string'||data.avatar.length>Math.ceil(1024*1024/3)*4||data.avatar.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(data.avatar))throw fail(400,'Invalid profile photo');
    photo=Buffer.from(data.avatar,'base64');const info=imageInfo(photo);
    if(photo.length>1024*1024||photo.toString('base64')!==data.avatar||!info||info.width>2048||info.height>2048)throw fail(400,'Use a PNG or JPEG profile photo');
    mime=info.mime;
   }
   return tx(async c=>{
    await c.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor]);const old=await profile(c,actor);
    if(!old)throw fail(404,'Profile unavailable');
    const {policy}=await readGovernance(c,{lock:true});if(!policy.edit_name&&old.name!==name||!policy.edit_bio&&old.bio!==bio||!policy.edit_avatar&&changePhoto)throw fail(403,'Organization profile editing policy denies this action');
    if(old.name===name&&old.bio===bio&&!photo&&(!changePhoto||old.avatar_updated_at===null))return old;
    await c.query('UPDATE users SET name=$1 WHERE id=$2',[name,actor]);
    await c.query('INSERT INTO personal_profiles(user_id,bio) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio',[actor,bio]);
    if(changePhoto)await c.query('UPDATE personal_profiles SET avatar=$1,avatar_type=$2,avatar_updated_at=GREATEST(avatar_updated_at+1,$3) WHERE user_id=$4',[photo,mime,Date.now(),actor]);
    // Directory is shared in this single-organization fixture. Update stream
    // rows in deterministic order without publishing profile bytes in the signal.
    for(const {id} of (await c.query('SELECT id FROM users ORDER BY id COLLATE "C"')).rows)await bumpUser(c,id);
    return profile(c,actor)
   });
  },
  async avatar(actor,id){return tx(async c=>{
   if(!await profile(c,actor)||!await profile(c,id))throw fail(404,'Profile photo unavailable');
   if(actor!==id&&!(await readGovernance(c,{lock:true})).policy.show_avatar)throw fail(404,'Profile photo unavailable');
   const {rows:[r]}=await c.query('SELECT avatar,avatar_type FROM personal_profiles WHERE user_id=$1',[id]);
   if(!r?.avatar||imageInfo(r.avatar)?.mime!==r.avatar_type)throw fail(404,'Profile photo unavailable');
   return {content:r.avatar,mime:r.avatar_type};
  })},
  async star(actor,data){
   if(Object.keys(data).some(k=>!['user_id','starred'].includes(k))||typeof data.starred!=='boolean'||typeof data.user_id!=='string'||!/^[a-z][a-z0-9_-]{2,39}$/.test(data.user_id)||data.user_id===actor)throw fail(400,'Invalid starred contact');
   return tx(async c=>{
    if(!await profile(c,data.user_id))throw fail(404,'Contact unavailable');
    const r=data.starred?await c.query('INSERT INTO personal_starred_contacts VALUES($1,$2) ON CONFLICT DO NOTHING',[actor,data.user_id]):await c.query('DELETE FROM personal_starred_contacts WHERE owner_id=$1 AND contact_id=$2',[actor,data.user_id]);
    if(r.rowCount)await bumpUser(c,actor);return {starred_contact_ids:await stars(c,actor),changed:!!r.rowCount};
   });
  },
  labels:actor=>tx(c=>labels(c,actor)),
  async label(actor,data){return tx(async c=>{
   if(data.action==='assign'){if(typeof data.room!=='string')throw fail(403,'Not a room member');await access(c,data.room,actor,true)}
   await c.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
   if(data.action==='create'){
    const name=typeof data.name==='string'?data.name.trim():'';
    if(!name||name.length>40)throw fail(400,'Invalid label name');
    const old=await labels(c,actor);if(old.length>=20||old.some(x=>x.name===name))throw fail(409,'Label limit or duplicate name');
    await c.query('INSERT INTO personal_labels VALUES($1,$2,$3)',[randomUUID(),actor,name]);
   }else{
    if(typeof data.id!=='string'||!(await c.query('SELECT 1 FROM personal_labels WHERE id=$1 AND user_id=$2',[data.id,actor])).rowCount)throw fail(404,'Label not found');
    if(data.action==='delete')await c.query('DELETE FROM personal_labels WHERE id=$1 AND user_id=$2',[data.id,actor]);
    else if(data.action==='assign'){
     if(typeof data.active!=='boolean')throw fail(400,'Boolean state required');
     if(data.active)await c.query('INSERT INTO personal_label_rooms VALUES($1,$2) ON CONFLICT DO NOTHING',[data.id,data.room]);else await c.query('DELETE FROM personal_label_rooms WHERE label_id=$1 AND room_id=$2',[data.id,data.room]);
    }else throw fail(400,'Invalid label action');
   }
   await bumpUser(c,actor);return {labels:await labels(c,actor)}
  })},
  async important(actor){return tx(async c=>{
   const rooms=await listRooms(c,actor),byRoom=new Map(rooms.map(r=>[r.id,r.name]));
   const rows=(await c.query('SELECT f.message_id,f.flagged_at,m.room_id FROM personal_flags f JOIN messages m ON m.id=f.message_id JOIN members a ON a.room_id=m.room_id AND a.user_id=f.user_id WHERE f.user_id=$1 AND NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility x WHERE x.message_id=m.id AND x.user_id=$1) ORDER BY f.flagged_at DESC,f.message_id LIMIT 200',[actor])).rows;
   for(const rid of [...new Set(rows.map(r=>r.room_id))].sort())await access(c,rid,actor);
   const entries=[];for(const r of rows){entries.push({...r,room_name:byRoom.get(r.room_id),message:await get(c,actor,r.message_id)})}
   return {entries,chats:rooms.filter(r=>r.flagged_at)}
  })},
  async textPreview(room,actor,id,raw){if(raw!==null&&!/^[0-4]$/.test(raw))throw fail(400,'Invalid attachment part');return tx(async c=>{
   await access(c,room,actor);await active(c,room,actor,id);await assertAttachmentRead(c);
   const a=await readFilePart(c,id,Number(raw??0));if(!/\.(txt|csv|tsv|log|md|json)$/i.test(a.filename)||a.size>512*1024)throw fail(415,'Text preview unavailable');
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(a.content)}catch{throw fail(415,'Text preview unavailable')}
   if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text))throw fail(415,'Text preview unavailable');
   return {filename:a.filename,text,size:a.size}
  })}
 };
}
