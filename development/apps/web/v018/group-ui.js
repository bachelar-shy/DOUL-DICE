Object.assign(translations,{
 'View join and leave history':['가입·탈퇴 기록 보기','Xem lịch sử tham gia và rời nhóm'],
 'Join and leave history':['가입·탈퇴 기록','Lịch sử tham gia và rời nhóm'],
 'No membership changes recorded':['기록된 멤버 변경이 없습니다','Chưa có thay đổi thành viên nào được ghi nhận'],
 'Added {members}':['{members} 님을 추가했습니다','Đã thêm {members}'],
 'Removed {members}':['{members} 님을 제거했습니다','Đã xóa {members} khỏi nhóm'],
 '{members} left the group':['{members} 님이 그룹을 나갔습니다','{members} đã rời nhóm'],
 'By {actor}':['처리자 {actor}','Người thực hiện {actor}'],
 'Unavailable member':['확인할 수 없는 멤버','Thành viên không xác định'],
 'Loading membership history…':['가입·탈퇴 기록을 불러오는 중…','Đang tải lịch sử tham gia và rời nhóm…'],
 'Retry membership history':['가입·탈퇴 기록 다시 불러오기','Tải lại lịch sử tham gia và rời nhóm'],
 'Could not load membership history':['가입·탈퇴 기록을 불러오지 못했습니다','Không tải được lịch sử tham gia và rời nhóm']
});
let groupInfo=null,groupRequest=0,groupBusy=false,groupHistoryDialog=null;
function clearGroupInfo(){groupInfo=null;groupRequest++;groupHistoryDialog?.close()}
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
  const history=groupButton('View join and leave history',openGroupHistory);
  history.id='group-history-open';
  wrap.append(history);
  const note=document.createElement('textarea');note.value=info.announcement?.text||'';note.maxLength=2000;note.setAttribute('aria-label',t('Announcement'));note.rows=3;
  wrap.append(note,groupButton('Save announcement',()=>groupAction({action:'announcement',text:note.value})));
 }else groupHistoryDialog?.close();
 if(can||!info.policy.manager_invites_only)wrap.append(groupButton('Add members',()=>openGroupAdd(info)));
 if(owner){
  const policy=document.createElement('div');policy.className='group-policy';policy.append(textNode('strong','',t('Group sharing policy')));
  const invite=document.createElement('input'),share=document.createElement('input');invite.type=share.type='checkbox';invite.checked=!!info.policy.manager_invites_only;share.checked=!!info.policy.restrict_sharing;
  for(const [el,label] of [[invite,'Only managers may invite'],[share,'Restrict forwarding and downloads']]){const l=document.createElement('label');l.append(el,textNode('span','',t(label)));policy.append(l)}
  policy.append(textNode('p','note',t('Sharing limits apply to app actions, not screenshots.')),groupButton('Save policy',()=>groupAction({action:'policy',manager_invites_only:invite.checked,restrict_sharing:share.checked})));wrap.append(policy)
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
function groupHistoryRow(event){
 const row=document.createElement('li');
 const members=new Intl.ListFormat(uiLanguage()).format(event.affected)||t('Unavailable member');
 const label={add:'Added {members}',remove:'Removed {members}',leave:'{members} left the group'}[event.action];
 const time=textNode('time','note',dateLabel(event.created_at)+' '+messageTime(event.created_at));
 time.dateTime=event.created_at;
 row.append(textNode('strong','',t(label,{members})),time);
 if(event.action!=='leave')row.append(textNode('span','note',t('By {actor}',{actor:event.actor})));
 return row;
}
function openGroupHistory(){
 if(groupHistoryDialog?.open||!['owner','admin'].includes(groupInfo?.my_role))return;
 const r=room;
 const dialog=document.createElement('dialog');
 groupHistoryDialog=dialog;
 dialog.id='group-history-dialog';
 dialog.setAttribute('aria-labelledby','group-history-title');
 const title=textNode('h2','',t('Join and leave history'));
 title.id='group-history-title';
 const close=groupButton('Close',()=>dialog.close());
 close.autofocus=true;
 const head=document.createElement('div');
 head.className='dialog-head';
 head.append(title,close);
 const body=document.createElement('div');
 body.className='dialog-body';
 const entries=document.createElement('ol');
 const status=textNode('p','note','');
 status.setAttribute('role','status');
 const more=groupButton('Load more',()=>load(cursor));
 more.hidden=true;
 body.append(entries,status,more);
 dialog.append(head,body);
 dialog.addEventListener('close',()=>{
  dialog.remove();
  if(groupHistoryDialog!==dialog)return;
  groupHistoryDialog=null;
  if(r===room&&sidePanel==='details')$('group-history-open')?.focus();
 });
 document.body.append(dialog);
 dialog.showModal();
 let cursor='',busy=false;
 async function load(before){
  if(busy)return;
  busy=true;
  const hadFocus=document.activeElement===more;
  more.disabled=true;
  status.textContent=t('Loading membership history…');
  try{
   const query=before?'history&before='+before:'history';
   const result=await api('/api/rooms/'+r+'/management?'+query);
   if(!dialog.open||r!==room)return;
   cursor=result.next_before;
   const first=entries.children.length;
   entries.append(...result.events.map(groupHistoryRow));
   status.textContent=entries.children.length?'':t('No membership changes recorded');
   more.hidden=cursor===null;
   more.textContent=t('Load more');
   const newEntry=entries.children[first];
   if(hadFocus&&newEntry){
    newEntry.tabIndex=-1;
    newEntry.focus();
   }else if(hadFocus&&more.hidden)close.focus();
  }catch{
   if(dialog.open&&r===room){
    status.textContent=t('Could not load membership history');
    more.textContent=t('Retry membership history');
    more.hidden=false;
   }
  }finally{
   busy=false;
   more.disabled=false;
  }
 }
 void load(cursor);
}
async function openGroupAdd(info){
 const r=room;const el=$('group-add-list');el.replaceChildren();$('group-add-error').textContent='';$('group-add-dialog').showModal();
 try{const people=(await api('/api/people')).people;if(r!==room||!$('group-add-dialog').open)return;
  for(const p of people.filter(p=>!info.members.some(m=>m.id===p.id))){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=p.id;label.append(input,textNode('span','',p.name));el.append(label)}
  if(!el.childElementCount)el.append(textNode('p','note',t('No other members')))
 }catch(e){$('group-add-error').textContent=t(e.message)}
}
function initGroupUI(){
 $('announcement-bar').onclick=()=>{if(sidePanel!=='details')$('details-toggle').click()};
 $('group-add-cancel').onclick=()=>$('group-add-dialog').close();
 $('group-add-form').onsubmit=async e=>{e.preventDefault();const members=Array.from($('group-add-list').querySelectorAll('input:checked')).map(x=>x.value);if(!members.length)return;$('group-add-dialog').close();await groupAction({action:'add',members})}
}

function sharingRestricted(){return !!rooms.find(r=>r.id===room)?.restrict_sharing}
function renderGroupBanner(){
 const r=rooms.find(r=>r.id===room),text=r?.announcement_text||'';
 $('announcement-text').textContent=text;$('announcement-bar').classList.toggle('hidden',!text);
 document.querySelector('.header').classList.toggle('has-announcement',!!text);
 document.querySelector('.chat').dataset.sharing=r?.restrict_sharing?'restricted':'normal';
 $('selection-forward').disabled=sharingRestricted()||!selectedMessages.size;
}
