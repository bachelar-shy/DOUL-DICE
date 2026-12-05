let groupInfo=null,groupRequest=0,groupBusy=false;
function clearGroupInfo(){groupInfo=null;groupRequest++}
async function loadGroupInfo(){
 const r=room,n=++groupRequest;if(!r||sidePanel!=='details')return;
 try{const result=await api('/api/rooms/'+r+'/management');if(n===groupRequest&&r===room&&sidePanel==='details'){if(JSON.stringify(groupInfo)!==JSON.stringify(result)){groupInfo=result;renderDetailsPanel()}}}
 catch(e){if(n===groupRequest&&sidePanel==='details')$('detail-error').textContent=t(e.message)}
}
async function groupAction(data){
 if(groupBusy||!room)return;const r=room,g=generation;groupBusy=true;
 try{const result=await api('/api/rooms/'+r+'/management','POST',data);
  if(g===generation&&!result.left)groupInfo=result;
  await refreshRooms();if(g===generation&&sidePanel==='details')renderDetailsPanel();requestSync()
 }catch(e){if(g===generation)$('detail-error').textContent=t(e.message)}finally{groupBusy=false}
}
function groupButton(label,action){const b=textNode('button','subtle-button',t(label));b.type='button';b.onclick=action;return b}
function appendGroupManagement(body){
 const info=groupInfo;if(!info||info.room.id!==room||info.room.kind!=='group')return;
 const can=['owner','admin'].includes(info.my_role),owner=info.my_role==='owner';
 const wrap=document.createElement('section');wrap.className='group-manage';
 wrap.append(textNode('h3','',t('Group management')),textNode('p','note',t('Your role')+': '+t(info.my_role)));
 if(info.announcement?.text)wrap.append(textNode('h4','',t('Announcement')),textNode('p','group-announcement',info.announcement.text));
 if(can){
  const name=document.createElement('input');name.value=info.room.name;name.maxLength=100;name.setAttribute('aria-label',t('Group name'));
  wrap.append(name,groupButton('Save group name',()=>groupAction({action:'rename',name:name.value})));
  const note=document.createElement('textarea');note.value=info.announcement?.text||'';note.maxLength=2000;note.setAttribute('aria-label',t('Announcement'));note.rows=3;
  wrap.append(note,groupButton('Save announcement',()=>groupAction({action:'announcement',text:note.value})),groupButton('Add members',()=>openGroupAdd(info)));
 }
 const list=document.createElement('div');list.className='group-role-list';
 for(const m of info.members){
  const row=document.createElement('div');row.className='group-role-row';const desc=document.createElement('div');desc.append(textNode('strong','',m.name),textNode('small','note',t(m.role)));row.append(desc);
  if(m.id!==person.id&&can&&m.role!=='owner'){
   if(owner){row.append(groupButton(m.role==='admin'?'Make member':'Make admin',()=>groupAction({action:'role',user_id:m.id,role:m.role==='admin'?'member':'admin'})),groupButton('Transfer ownership',()=>{if(confirm(t('Transfer ownership')+' — '+m.name+'?'))groupAction({action:'transfer',user_id:m.id})}))}
   if(owner||m.role==='member')row.append(groupButton('Remove member',()=>{if(confirm(t('Remove member')+' — '+m.name+'?'))groupAction({action:'remove',user_id:m.id})}));
  }
  list.append(row);
 }
 wrap.append(list);
 if(!owner)wrap.append(groupButton('Leave group',()=>{if(confirm(t('Leave group')+'?'))groupAction({action:'leave'})}));
 body.append(wrap)
}
async function openGroupAdd(info){
 const r=room;const el=$('group-add-list');el.replaceChildren();$('group-add-error').textContent='';$('group-add-dialog').showModal();
 try{const people=(await api('/api/people')).people;if(r!==room||!$('group-add-dialog').open)return;
  for(const p of people.filter(p=>!info.members.some(m=>m.id===p.id))){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=p.id;label.append(input,textNode('span','',p.name));el.append(label)}
  if(!el.childElementCount)el.append(textNode('p','note',t('No other members')))
 }catch(e){$('group-add-error').textContent=t(e.message)}
}
function initGroupUI(){
 $('group-add-cancel').onclick=()=>$('group-add-dialog').close();
 $('group-add-form').onsubmit=async e=>{e.preventDefault();const members=Array.from($('group-add-list').querySelectorAll('input:checked')).map(x=>x.value);if(!members.length)return;$('group-add-dialog').close();await groupAction({action:'add',members})}
}
