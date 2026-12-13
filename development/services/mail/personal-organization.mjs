import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,missing,denied,conflict,fail,object,uuid,rev,str,choice,bool,address} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const kinds=['label','contact','signature','template','filter'];
const dto=r=>({id:r.id,kind:r.kind,value:r.value,active:r.active,revision:Number(r.revision)});
export function normalizeEntry(kind,value){
 const v=object(value),name=str(v.name,100).trim();
 if(kind==='label')return {name,color:choice(v.color??'gray',['gray','blue','green','yellow','red','purple'])};
 if(kind==='contact')return {name,address:address(v.address)};
 if(kind==='signature')return {name,bodyText:str(v.bodyText??'',5000,0)};
 if(kind==='template'){const subject=str(v.subject??'',998,0);if(/[\r\n]/.test(subject))throw bad();return {name,subject,bodyText:str(v.bodyText??'',100000,0)}}
 if(kind==='filter'){const field=choice(v.field,['sender','subject']),match=str(v.match,200).trim();return {name,field,match:field==='sender'?address(match):match,labelId:uuid(v.labelId)}}
 throw bad()
}
export function filterMatches(rule,mail){const a=String(mail[rule.field]??'').normalize('NFKC').toLowerCase(),b=rule.match.normalize('NFKC').toLowerCase();return rule.field==='sender'?a===b:a.includes(b)}
export async function personalReady(c){return !!(await one(c,"SELECT to_regclass('dice_mail.personal_entries') IS NOT NULL AS ready")).ready}
export async function applyPersonalFilters(c,mb,mail){
 if(!await personalReady(c))return;
 const {rows}=await c.query("SELECT f.value FROM dice_mail.personal_entries f JOIN dice_mail.personal_entries l ON l.id=(f.value->>'labelId')::uuid AND l.mailbox_id=f.mailbox_id AND l.user_id=f.user_id AND l.kind='label' AND l.active WHERE f.mailbox_id=$1 AND f.user_id=$2 AND f.kind='filter' AND f.active ORDER BY f.id LIMIT 301",[mb.id,mb.owner_id]);
 if(rows.length>300)throw fail(422,'Too many personal filters');
 for(const x of rows)if(filterMatches(x.value,mail))await c.query('INSERT INTO dice_mail.personal_labels(mailbox_id,user_id,label_id,message_id) VALUES($1,$2,$3,$4) ON CONFLICT(label_id,message_id) DO NOTHING',[mb.id,mb.owner_id,x.value.labelId,mail.id])
}
export function createPersonalOrganization(pool,{account,mailbox,message,command,bump}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function access(c,actor,id,write=false){await account(c,actor);if(!await personalReady(c))throw fail(503,'Personal organization unavailable');const mb=await mailbox(c,id,actor,'read',write);await account(c,mb.owner_id);return mb}
 async function entry(c,actor,mb,id,kind=null){const r=await one(c,'SELECT * FROM dice_mail.personal_entries WHERE id=$1 AND mailbox_id=$2 AND user_id=$3',[uuid(id),mb,actor]);if(!r||kind&&r.kind!==kind)throw missing();return r}
 async function list(c,actor,mb,kind){await access(c,actor,mb);choice(kind,kinds);const {rows}=await c.query('SELECT * FROM dice_mail.personal_entries WHERE mailbox_id=$1 AND user_id=$2 AND kind=$3 AND active ORDER BY id LIMIT 301',[mb,actor,kind]);if(rows.length>300)throw fail(422,'Too many entries');return {entries:rows.map(dto)}}
 return Object.freeze({
  list:(actor,mb,kind)=>tx(c=>list(c,actor,mb,kind)),
  set:(actor,mb,id,data,op)=>tx(c=>command(c,actor,op,'personal.set',[mb,id,data],async key=>{
   await access(c,actor,mb,true);const d=object(data),kind=choice(d.kind,kinds),active=bool(d.active),expected=rev(d.expectedRevision,0);
   const prior=id?await entry(c,actor,mb,id,kind):null;
   if(Number(prior?.revision??0)!==expected||!prior&&!active)throw conflict();
   const value=active?normalizeEntry(kind,d.value):prior.value;
   if(active&&kind==='filter'){
    const label=await entry(c,actor,mb,value.labelId,'label');if(!label.active)throw missing()
   }
   if(!prior&&Number((await one(c,'SELECT count(*)::int n FROM dice_mail.personal_entries WHERE mailbox_id=$1 AND user_id=$2 AND kind=$3 AND active',[mb,actor,kind])).n)>=300)throw fail(422,'Entry limit');
   const r=prior?await one(c,'UPDATE dice_mail.personal_entries SET value=$2,active=$3,revision=revision+1 WHERE id=$1 RETURNING *',[id,JSON.stringify(value),active]):await one(c,'INSERT INTO dice_mail.personal_entries(mailbox_id,user_id,kind,value) VALUES($1,$2,$3,$4) RETURNING *',[mb,actor,kind,JSON.stringify(value)]);
   await c.query('INSERT INTO dice_mail.personal_history(actor_id,entry_id,operation_id,before_state,after_state) VALUES($1,$2,$3,$4,$5)',[actor,r.id,key,prior?JSON.stringify(dto(prior)):null,JSON.stringify(dto(r))]);await bump(c,[actor]);return {ref:{id:r.id},value:dto(r)}
  },async ref=>{await access(c,actor,mb);return dto(await entry(c,actor,mb,ref.id))})),
  setLabel:(actor,id,labelId,data,op)=>tx(c=>command(c,actor,op,'personal.label',[id,labelId,data],async key=>{
   const {mb}=await message(c,id,actor,'read',true);await access(c,actor,mb.id);const label=await entry(c,actor,mb.id,labelId,'label');if(!label.active)throw missing();
   const active=bool(data.active),old=await one(c,'SELECT * FROM dice_mail.personal_labels WHERE label_id=$1 AND message_id=$2',[labelId,id]);
   if(rev(data.expectedRevision,0)!==Number(old?.revision??0)||!old&&!active)throw conflict();
   const r=await one(c,'INSERT INTO dice_mail.personal_labels(mailbox_id,user_id,label_id,message_id,active) VALUES($1,$2,$3,$4,$5) ON CONFLICT(label_id,message_id) DO UPDATE SET active=EXCLUDED.active,revision=dice_mail.personal_labels.revision+1 RETURNING *',[mb.id,actor,labelId,id,active]);
   const value={messageId:id,labelId,active,revision:Number(r.revision)};await c.query('INSERT INTO dice_mail.personal_history(actor_id,entry_id,operation_id,before_state,after_state) VALUES($1,$2,$3,$4,$5)',[actor,labelId,key,old?JSON.stringify({active:old.active,revision:Number(old.revision)}):null,JSON.stringify(value)]);await bump(c,[actor]);return {ref:{id, labelId},value}
  },async ref=>{const {mb}=await message(c,ref.id,actor);await access(c,actor,mb.id);const l=await entry(c,actor,mb.id,ref.labelId,'label');if(!l.active)throw missing();const r=await one(c,'SELECT * FROM dice_mail.personal_labels WHERE label_id=$1 AND message_id=$2',[ref.labelId,ref.id]);if(!r)throw missing();return {messageId:ref.id,labelId:ref.labelId,active:r.active,revision:Number(r.revision)}})),
  messageLabels:(actor,id)=>tx(async c=>{await account(c,actor);const {mb}=await message(c,id,actor);await access(c,actor,mb.id);const {rows}=await c.query("SELECT e.id,e.value,l.revision,l.active FROM dice_mail.personal_labels l JOIN dice_mail.personal_entries e ON e.id=l.label_id WHERE l.message_id=$1 AND l.user_id=$2 AND e.active ORDER BY e.id",[id,actor]);return {labels:rows.map(r=>({id:r.id,...r.value,active:r.active,revision:Number(r.revision)}))}}),
  listLabelMessages:(actor,mb,id)=>tx(async c=>{await access(c,actor,mb);const l=await entry(c,actor,mb,id,'label');if(!l.active)throw missing();const {rows}=await c.query('SELECT message_id FROM dice_mail.personal_labels WHERE label_id=$1 AND active ORDER BY message_id LIMIT 501',[id]);if(rows.length>500)throw fail(422,'Narrow label selection');return {messageIds:rows.map(r=>r.message_id)}})
 })
}
