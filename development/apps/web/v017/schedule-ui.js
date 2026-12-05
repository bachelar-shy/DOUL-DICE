let scheduledRows=[],scheduleRoom='',scheduleRequest=0,scheduleEditing=null;
function localDateTime(ms){const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function renderScheduled(){
 const el=$('scheduled-bar');el.replaceChildren();const p=scheduledRows.find(s=>s.status==='pending'),latest=scheduledRows[0];
 el.classList.toggle('hidden',!p&&(!latest||latest.status!=='failed'));
 if(p){const label=textNode('span','',t('Scheduled message')+' · '+new Date(p.due_at).toLocaleString(uiLanguage()));label.title=p.text;const b=textNode('button','subtle-button',t('Edit'));b.type='button';b.onclick=()=>openSchedule(p);el.append(icon('clock'),label,b)}
 else if(latest?.status==='failed'){el.append(textNode('span','note',t('Scheduled delivery failed')),textNode('span','',t(latest.error||'Delivery permission changed')))}
 $('schedule-open').disabled=!room||!!p||sending||!!queued[room];
}
async function refreshScheduled(){
 const r=room,n=++scheduleRequest;if(!r)return;
 try{const d=await api('/api/rooms/'+r+'/scheduled');if(r===room&&n===scheduleRequest){scheduledRows=d.scheduled;scheduleRoom=r;renderScheduled()}}catch{}
}
function openSchedule(existing=null){
 if(!room||sending||queued[room])return;
 if(!existing&&(reply||(fileDrafts.get(room)||[]).length||formatPayload().length||mentionIds($('text').value,room).length)){notify('Scheduled messages currently support plain text only');return}
 if(!existing&&!$('text').value.trim()){notify('Write a message');return}
 scheduleEditing={r:room,original:existing,id:existing?.id||crypto.randomUUID(),initial:$('text').value};
 $('schedule-text').value=existing?.text||$('text').value;$('schedule-time').value=localDateTime(existing?.due_at||Date.now()+3600000);
 $('schedule-time').min=localDateTime(Date.now());$('schedule-error').textContent='';
 $('schedule-now').classList.toggle('hidden',!existing);$('schedule-cancel-message').classList.toggle('hidden',!existing);$('schedule-dialog').showModal()
}
async function mutateSchedule(action){
 const e=scheduleEditing;if(!e||e.r!==room)return;
 const controls=$('schedule-dialog').querySelectorAll('button');for(const b of controls)b.disabled=true;
 try{
  const data={action,id:e.id,revision:e.original?.revision,text:$('schedule-text').value,due_at:new Date($('schedule-time').value).getTime()};
  const result=await api('/api/rooms/'+e.r+'/scheduled','POST',data);
  if(e.r===room){
   if(action==='create'&&$('text').value===e.initial){await clearSyncedDraftForSend(e.r,e.initial);$('text').value='';drafts.delete(room);formatDrafts.delete(room);mentionDrafts.delete(room);updateComposer();saveDrafts()}
   $('schedule-dialog').close();await refreshScheduled();requestSync();
   if(result.status==='failed')notify('Scheduled delivery failed')
  }
 }catch(err){$('schedule-error').textContent=t(err.message)}finally{for(const b of controls)b.disabled=false}
}
function initScheduleUI(){
 $('schedule-open').onclick=()=>openSchedule();$('schedule-close').onclick=()=>$('schedule-dialog').close();
 $('schedule-form').onsubmit=e=>{e.preventDefault();mutateSchedule(scheduleEditing?.original?'edit':'create')};
 $('schedule-now').onclick=()=>{if(confirm(t('Send now')+'?'))mutateSchedule('send-now')};
 $('schedule-cancel-message').onclick=()=>{if(confirm(t('Cancel scheduled message')+'?'))mutateSchedule('cancel')};
}
function resetScheduled(){scheduledRows=[];scheduleRoom='';scheduleRequest++;if($('schedule-dialog').open)$('schedule-dialog').close();renderScheduled()}
