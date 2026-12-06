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
    const initialMessageId=window.diceOpenMailMessage??null;window.diceOpenMailMessage=null;mounted=m.mountMail(root(),{api:call,locale:uiLanguage(),initialMessageId,eligibleChatTargets:targets,onShare:capabilities.chat_targets?message=>m.openMailSharePicker(root(),{message,api:call,targets,locale:uiLanguage()}):null});
   }
  }catch{if(seq===version)root().textContent=t('Unavailable')}
 }
 window.diceRenderMailCard=async item=>{
  const {m,contents,bubble}=item;
  contents.querySelector('.dice-native-mail-card')?.remove();bubble.classList.remove('hidden');
  if(!capabilities.mail||!['mail_share','mail_assistant'].includes(m.typed_card_kind)||m.hidden||m.recalled)return;
  const host=document.createElement('div');host.className='dice-native-mail-card';contents.append(host);
  try{style('mail/mail.css');const module=mailModule??=await import('/ui/phase2/mail/mail-ui.js');if(!host.isConnected||item.m.hidden||item.m.recalled)return;
   const ok=await module.mountChatMailCard(host,{api:call,chatMessageId:m.id,locale:uiLanguage(),onOpenMail:id=>{window.diceOpenMailMessage=id;showNavigation('mail')}});
   if(ok&&host.isConnected)bubble.classList.add('hidden')
  }catch{if(host.isConnected)host.remove()}
 };
 appInfo.then(info=>{
  capabilities=info?.phase2??{};window.dicePhase2Capabilities=capabilities;localize();
  for(const k of ['calendar','mail']){const b=document.getElementById('nav-'+k);b.classList.toggle('hidden',!capabilities[k]);b.onclick=()=>showNavigation(k)}
  document.addEventListener('dice-navigation-change',()=>{const view=document.getElementById('app').dataset.nav;void open(view)});
  document.addEventListener('dice-language-change',()=>{localize();const view=document.getElementById('app').dataset.nav;if(capabilities[view])void open(view)});
 });
})();
