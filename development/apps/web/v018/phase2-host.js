// Activated only by the authenticated PostgreSQL host capability flag.
// Reuse the existing session and API; never keep a second bearer token.
(()=>{
 let capabilities={},mounted=null,version=0,mailModule=null;
 const root=()=>document.getElementById('phase2-workspace');
 const call=(method,path,data,options={})=>api('/api/phase2/v1'+path,method,data,method==='GET'?{}:{idempotencyKey:options.idempotencyKey??crypto.randomUUID()});
 function style(path){const href='/ui/phase2/'+path;if(document.querySelector('link[href="'+href+'"]'))return;const l=document.createElement('link');l.rel='stylesheet';l.href=href;document.head.append(l)}
 function localize(){const labels=uiLanguage()==='ko'?['일정','메일']:uiLanguage()==='vi'?['Lịch','Thư']:['Calendar','Mail'];for(const [i,k] of ['calendar','mail'].entries()){const b=document.getElementById('nav-'+k);b.textContent=labels[i];b.setAttribute('aria-label',labels[i])}}
 async function open(view){
  const seq=++version;mounted?.dispose?.();mounted=null;root().replaceChildren();
  if(!capabilities[view]||!person)return;
  try{
   if(view==='calendar'){style('calendar/calendar.css');const m=await import('/ui/phase2/calendar/calendar-ui.js');if(seq!==version)return;
    mounted=m.mountCalendar(root(),{api:call,locale:uiLanguage(),...(capabilities.task_milestones?{loadTaskMilestones:q=>call('GET','/calendar/task-milestones?'+new URLSearchParams(q)),onOpenTask:async id=>{showNavigation('tasks');await loadTaskView();if(taskRows().some(r=>r.id===id)){taskSelected=id;renderTaskView()}}}:{})});
   }else if(view==='mail'){style('mail/mail.css');const m=mailModule??=await import('/ui/phase2/mail/mail-ui.js');let targets=[];
    if(capabilities.chat_targets)targets=(await call('GET','/mail/chat-targets')).targets;
    if(seq!==version)return;
    const initialMessageId=window.diceOpenMailMessage??null;window.diceOpenMailMessage=null;mounted=m.mountMail(root(),{api:call,locale:uiLanguage(),initialMessageId,eligibleChatTargets:targets,onShare:capabilities.chat_targets?async message=>{try{const fresh=(await call('GET','/mail/chat-targets')).targets;if(seq===version&&root().isConnected)m.openMailSharePicker(root(),{message,api:call,targets:fresh,locale:uiLanguage()})}catch{notify('Unavailable')}}:null});
   }
  }catch{if(seq===version)root().textContent=t('Unavailable')}
 }
 // Revalidate cards on the same core stream synchronization, not by trusting
 // a cached subject. Limit work to visible cards and open viewers.
 const cardOptions=(item,host)=>({api:call,chatMessageId:item.m.id,locale:uiLanguage(),
  onOpenMail:id=>{window.diceOpenMailMessage=id;showNavigation('mail')},
  onShare:capabilities.chat_targets?async value=>{
   try{
    // Only the authenticated mailbox owner/delegate can obtain the native
    // message and its current share candidates. A shared card is not authority.
    const [message,list]=await Promise.all([call('GET','/mail/messages/'+encodeURIComponent(value.messageId)),call('GET','/mail/chat-targets')]);
    if(!host.isConnected||!typed(item)||item.m.typed_card_kind!=='mail_assistant'||host.querySelector('dialog[open]'))return;
    mailModule.openMailSharePicker(host,{message,api:call,targets:list.targets,locale:uiLanguage()})
   }catch{notify('Unavailable')}
  }:null
 });
 function typed(item){return capabilities.mail&&['mail_share','mail_assistant'].includes(item.m.typed_card_kind)&&!item.m.hidden&&!item.m.recalled}
 function visible(host){const b=host.getBoundingClientRect(),t=document.getElementById('timeline').getBoundingClientRect();return !!host.querySelector('dialog[open]')||b.bottom>=t.top-160&&b.top<=t.bottom+160&&b.width>0&&t.height>0}
 async function refreshCard(item,{force=false}={}){
  const host=item.contents.querySelector('.dice-native-mail-card');
  if(!host||!typed(item))return;
  if(!visible(host)){mailModule?.clearChatMailCard(host,uiLanguage());host.dataset.checked='0';return}
  if(!force&&Date.now()-Number(host.dataset.checked||0)<2000)return;
  if(host.dataset.pending==='1')return;
  host.dataset.pending='1';
  try{
   style('mail/mail.css');const module=mailModule??=await import('/ui/phase2/mail/mail-ui.js');
   if(!host.isConnected||!typed(item))return;
   await module.mountChatMailCard(host,{...cardOptions(item,host),revalidate:true});
   if(host.isConnected&&typed(item)){host.dataset.checked=String(Date.now());item.bubble.classList.add('hidden')}
  }catch{if(host.isConnected)moduleUnavailable(host)}
  finally{delete host.dataset.pending}
 }
 function moduleUnavailable(host){if(mailModule)mailModule.clearChatMailCard(host,uiLanguage());else host.textContent=t('Unavailable');host.dataset.checked='0'}
 window.diceRenderMailCard=item=>{
  const {contents,bubble}=item;
  let host=contents.querySelector('.dice-native-mail-card');
  if(!typed(item)){host?.remove();return}
  if(!host){host=document.createElement('div');host.className='dice-native-mail-card';host.textContent=t('Loading…');contents.append(host)}
  bubble.classList.add('hidden');void refreshCard(item);
 };
 let refreshing=false,scrollFrame=0;
 window.diceRefreshMailCards=async ({offline=false,force=true}={})=>{
  if(!capabilities.mail)return;
  const entries=[...rendered.values()].filter(typed);
  if(offline){for(const item of entries){const host=item.contents.querySelector('.dice-native-mail-card');if(host)moduleUnavailable(host)}return}
  if(refreshing)return;
  refreshing=true;
  try{
   const active=[];
   for(const item of entries){const host=item.contents.querySelector('.dice-native-mail-card');if(!host)continue;
    if(visible(host))active.push(item);else if(host.dataset.checked!=='0')moduleUnavailable(host)}
   // No unbounded fan-out: at most four requests in flight.
   for(let i=0;i<Math.min(active.length,48);i+=4)await Promise.all(active.slice(i,i+4).map(item=>refreshCard(item,{force})));
   for(const item of active.slice(48)){const host=item.contents.querySelector('.dice-native-mail-card');if(host)moduleUnavailable(host)}
  }finally{refreshing=false}
 };
 document.getElementById('timeline').addEventListener('scroll',()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;void window.diceRefreshMailCards({force:false})})},{passive:true});
 appInfo.then(info=>{
  capabilities=info?.phase2??{};window.dicePhase2Capabilities=capabilities;localize();
  for(const k of ['calendar','mail']){const b=document.getElementById('nav-'+k);b.classList.toggle('hidden',!capabilities[k]);b.onclick=()=>showNavigation(k)}
  document.addEventListener('dice-navigation-change',()=>{const view=document.getElementById('app').dataset.nav;void open(view)});
  document.addEventListener('dice-language-change',()=>{localize();const view=document.getElementById('app').dataset.nav;if(capabilities[view])void open(view)});
 });
})();
