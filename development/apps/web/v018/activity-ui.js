let activityTimer=null,activityRetry=null,activityLast=0,typingAt=0,activityPending=false,activityBusy=false,inboxBusy=false,inboxCount=0,inboxPollAt=0;
// Coalesce throttled input instead of dropping the only typing notification.
function queueActivity(){
 if(!person||document.visibilityState!=='visible')return;
 activityPending=true;
 if(activityBusy||activityRetry)return;
 activityRetry=setTimeout(()=>{activityRetry=null;void updateActivity()},Math.max(0,1200-(Date.now()-activityLast)));
}
async function updateActivity(force=false){
 if(!person||document.visibilityState!=='visible')return;
 if(activityBusy){activityPending=true;return}
 const r=room,now=Date.now();
 if(!force&&now-activityLast<1200){queueActivity();return}
 activityPending=false;clearTimeout(activityRetry);activityRetry=null;activityBusy=true;activityLast=now;
 try{
  await api('/api/activity','POST',{room:r||null,active:true,typing:!!r&&!sending&&document.activeElement===$('text')&&!!$('text').value&&now-typingAt<5000});
  if(r&&r===room){const info=await api('/api/rooms/'+r+'/activity');if(r===room){
   const others=info.members.filter(m=>m.user_id!==person.id),typing=others.filter(m=>m.typing).map(m=>m.name),online=others.filter(m=>m.online).length;
   $('activity-typing').textContent=typing.length?typing.slice(0,3).join(', ')+' · '+t('Typing…'):'';
   $('activity-typing').classList.toggle('hidden',!typing.length);
   $('activity-presence').textContent=online?online+' '+t('Online'):'';
   $('activity-presence').classList.toggle('hidden',!online)
  }}
  if(now-inboxPollAt>=8000||$('inbox-dialog').open){inboxPollAt=now;await refreshInbox(false)}
 }catch{}finally{activityBusy=false;if(activityPending)queueActivity()}
}
function startActivity(){
 if(activityTimer)clearInterval(activityTimer);
 activityTimer=setInterval(()=>updateActivity(true),4000);updateActivity(true)
}
function clearActivity(){typingAt=0;$('activity-typing').classList.add('hidden');$('activity-presence').classList.add('hidden')}
// These are local presentation controls, not new notification delivery or
// access rules. The native inbox keeps all authorized items and read states.
function inboxPreference(){
 const fallback={details:true,count:'number'};
 try{const raw=person?JSON.parse(localStorage.getItem('dice.inbox.display.v1:'+person.id)||'null'):null;
  return {details:raw?.details!==false,count:['number','dot','hidden'].includes(raw?.count)?raw.count:'number'}
 }catch{return fallback}
}
function renderInboxCount(){
 const pref=inboxPreference(),el=$('inbox-count');el.textContent=pref.count==='dot'?'':inboxCount>99?'99+':String(inboxCount);
 el.classList.toggle('inbox-count-dot',pref.count==='dot');el.classList.toggle('hidden',!inboxCount||pref.count==='hidden');
}
function mountInboxDisplaySettings(){
 const dialog=$('settings-dialog'),row=$('mobile-inbox').closest('.settings-row');
 const details=document.createElement('label');details.className='settings-row';const label=textNode('span','',t('Show message details'));label.dataset.i18n='Show message details';
 const toggle=document.createElement('input');toggle.type='checkbox';toggle.id='inbox-show-details';details.append(label,toggle);
 const count=document.createElement('div');count.className='settings-row';const title=textNode('label','',t('Unread notification display'));title.htmlFor='inbox-display-count';title.dataset.i18n='Unread notification display';
 const select=document.createElement('select');select.id='inbox-display-count';for(const [v,k] of [['number','Gray number'],['dot','Red dot'],['hidden','Hide']]){const o=textNode('option','',t(k));o.value=v;o.dataset.i18n=k;select.append(o)}
 count.append(title,select);const note=textNode('p','note',t('Notification appearance in this browser only.'));note.id='inbox-display-note';note.dataset.i18n='Notification appearance in this browser only.';
 const sync=()=>{const p=inboxPreference();toggle.checked=p.details;select.value=p.count;renderInboxCount()};
 const save=()=>{if(!person)return;try{localStorage.setItem('dice.inbox.display.v1:'+person.id,JSON.stringify({details:toggle.checked,count:select.value}));sync()}catch{sync();notify('Could not save preference')}};
 toggle.onchange=select.onchange=save;dialog.addEventListener('toggle',()=>{if(dialog.open)sync()});row.after(details,count,note);sync()
}
async function refreshInbox(render=false){
 if(!person||inboxBusy)return;inboxBusy=true;
 try{
  const actor=person.id,d=await api('/api/inbox');if(person?.id!==actor)return;inboxCount=d.unread;renderInboxCount();
  const el=$('inbox-list');if(render||$('inbox-dialog').open){
   el.replaceChildren();if(!d.entries.length)el.append(textNode('p','note',t('No notifications')));
   for(const e of d.entries){
    const row=document.createElement('button');row.type='button';row.className='workspace-entry-link inbox-entry'+(e.seen?'':' inbox-unread');
    const details=inboxPreference().details,meta=details?e.room_name+' · '+e.message.sender_name+' · '+roomDate(e.message.created_at):roomDate(e.message.created_at);
    row.append(textNode('small','note',meta),textNode('span','workspace-excerpt',details?((e.message.mentions||[]).includes(person.id)?'@ '+e.message.text:e.message.text):t('You have received a message.')));
    row.onclick=async()=>{try{await api('/api/inbox','POST',{action:'one',id:e.id});$('inbox-dialog').close();jumpToMessage(e.room_id,e.id);refreshInbox(false)}catch(err){notify(err.message)}};el.append(row)
   }
  }
 }catch(e){if(render)$('inbox-list').replaceChildren(textNode('p','note',t(e.message)))}finally{inboxBusy=false}
}
function initActivityUI(){
 mountInboxDisplaySettings();
 $('mobile-inbox').onclick=()=>{$('settings-dialog').close();$('inbox-open').click()};
 $('inbox-open').onclick=()=>{$('inbox-dialog').showModal();refreshInbox(true)};
 $('inbox-close').onclick=()=>$('inbox-dialog').close();
 $('inbox-read-all').onclick=async()=>{try{await api('/api/inbox','POST',{action:'all'});await refreshInbox(true)}catch(e){notify(e.message)}};
 $('text').addEventListener('input',()=>{typingAt=Date.now();queueActivity()});
 $('text').addEventListener('focus',queueActivity);
 $('text').addEventListener('blur',queueActivity);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')updateActivity(true)});
 window.addEventListener('pagehide',()=>{clearInterval(activityTimer);clearTimeout(activityRetry);activityRetry=null;activityPending=false})
}
