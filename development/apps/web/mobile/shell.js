// Phone-only navigation layer; use the existing DICE identity, permissions and actions.
(()=>{
'use strict';
const $m=id=>document.getElementById(id),app=$m('app');
if(!app||document.documentElement.dataset.diceMobile!=='true')return;
const labels={
 en:{messages:'Messenger',contacts:'Contacts',tasks:'Tasks',calendar:'Calendar',mail:'Mail',meetings:'Meetings',projects:'Projects',more:'More',search:'Search',account:'Account',new:'New',edit:'Edit navigation',save:'Save',cancel:'Cancel',close:'Close',up:'Move up',down:'Move down',help:'Help',skip:'Skip',offline:'Offline — changes require confirmation',hint:'More opens your other authorized modules. Edit navigation to change the order.',ok:'Got it',exit:'Close DICE?',quick:'Quick add',unavailable:'This module is unavailable for your account.'},
 ko:{messages:'메신저',contacts:'연락처',tasks:'업무',calendar:'일정',mail:'메일',meetings:'회의',projects:'프로젝트',more:'더보기',search:'검색',account:'계정',new:'추가',edit:'메뉴 편집',save:'저장',cancel:'취소',close:'닫기',up:'위로 이동',down:'아래로 이동',help:'도움말',skip:'건너뛰기',offline:'오프라인 — 변경 결과 확인 필요',hint:'더보기에서 권한이 있는 다른 모듈을 열고 메뉴 순서를 변경할 수 있습니다.',ok:'확인',exit:'DICE를 종료할까요?',quick:'빠른 업무 등록',unavailable:'이 계정에서 사용할 수 없는 모듈입니다.'},
 vi:{messages:'Tin nhắn',contacts:'Liên hệ',tasks:'Công việc',calendar:'Lịch',mail:'Thư',meetings:'Họp',projects:'Dự án',more:'Thêm',search:'Tìm kiếm',account:'Tài khoản',new:'Thêm mới',edit:'Sửa điều hướng',save:'Lưu',cancel:'Hủy',close:'Đóng',up:'Di chuyển lên',down:'Di chuyển xuống',help:'Trợ giúp',skip:'Bỏ qua',offline:'Ngoại tuyến — cần xác nhận thay đổi',hint:'Mở Thêm để xem các mô-đun bạn có quyền dùng và đổi thứ tự.',ok:'Đã hiểu',exit:'Đóng DICE?',quick:'Thêm công việc',unavailable:'Tài khoản không có quyền dùng mô-đun này.'}
};
const map={messages:['nav-messages','messages'],contacts:['nav-contacts','contacts'],tasks:['nav-tasks','select'],calendar:['nav-calendar','calendar'],mail:['nav-mail','mail'],meetings:['mtg-open','video'],projects:['nav-projects','projects']};
const def=['messages','calendar','tasks','contacts','mail','meetings','projects'];
const lang=()=>{try{return uiLanguage()}catch{return 'en'}};
const L=k=>(labels[lang()]||labels.en)[k]||labels.en[k]||k;
const actor=()=>{try{return person?.id||''}catch{return ''}};
const node=(tag,cls='',value='')=>{const n=document.createElement(tag);n.className=cls;if(value)n.textContent=value;return n};
function glyph(k){try{return icon(k)}catch{return node('span','','•')}}
function button(txt,fn,cls=''){const b=node('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b}
function ib(k,name,fn){const b=button('',fn,'mob-icon');b.append(glyph(k));b.setAttribute('aria-label',name);b.title=name;return b}
function authorized(k){const n=$m(map[k]?.[0]);return !!n&&!n.hidden&&!n.classList.contains('hidden')&&!n.disabled}
function storageKey(){return 'dice.mobile.order.v1.'+actor()}
function order(){let saved=[];try{if(actor())saved=JSON.parse(localStorage.getItem(storageKey())||'[]')}catch{}if(!Array.isArray(saved))saved=[];return [...new Set([...saved.filter(k=>def.includes(k)),...def])].filter(authorized)}
function active(){return $m('mtg-center')&&!$m('mtg-center').hidden?'meetings':(app.dataset.nav||'messages')}
function visible(el){return !!el&&!el.hidden&&!el.classList.contains('hidden')&&el.getClientRects().length>0}
const nav=node('nav');nav.id='mobile-global-nav';nav.setAttribute('aria-label','Workspace navigation');
const top=node('header');top.id='mobile-topbar';
const profile=ib('member',L('account'),()=>{try{toggleNavigationPopover('profile-menu',profile.id)}catch{$m('settings-open')?.click()}});
const heading=node('strong');const search=ib('search',L('search'),()=>$m('mobile-global-search')?.click());
const create=ib('plus-circle',L('new'),()=>{if(active()==='tasks'){if(window.DiceMobileTasks?.createInContext)void window.DiceMobileTasks.createInContext();else void openTaskCreate();return}if(active()==='messages'||active()==='contacts'){toggleNavigationPopover('create-menu',create.id);return}if(active()==='calendar')document.querySelector('.dc-header .dc-primary')?.click();else if(active()==='mail')document.querySelector('.dm-native-folders .dm-primary')?.click();else if(active()==='projects')window.diceOpenProjectRegistration?.();else if(active()==='meetings')$m('mtg-start-new')?.click()});
profile.id='mobile-profile-button';create.id='mobile-create-button';top.append(profile,heading,search,create);
app.append(top,nav);
const offline=node('div','mob-offline');offline.setAttribute('role','status');offline.hidden=navigator.onLine;document.body.append(offline);
function updateOffline(){offline.textContent=L('offline');offline.hidden=navigator.onLine}
window.addEventListener('offline',updateOffline);window.addEventListener('online',updateOffline);
let pane=null,signature='',hintEl=null,hintKey=null,hintAnchor=null,quickPending=new URLSearchParams(location.search).get('mobile_action')==='quick_add',queued=false;
function closeSheet(){if(pane?.open)pane.close()}
function sheet(title,fill){closeSheet();const d=node('dialog','mob-sheet'),head=node('header','mob-sheet-head'),body=node('div','mob-sheet-body');d.setAttribute('aria-label',title);head.append(node('h2','',title),ib('close',L('close'),()=>d.close()));d.append(head,body);document.body.append(d);pane=d;d.addEventListener('close',()=>{if(pane===d)pane=null;d.remove();schedule()},{once:true});fill(body,d);d.showModal();return d}
function askNav(k){
 if(!authorized(k)){if(typeof notify==='function')notify(L('unavailable'));return false}
 closeSheet();dismissHint(false);
 if(active()!=='meetings'&&k==='meetings')$m('mtg-open').click();
 else if(k!=='meetings'){
  if(k==='messages'&&!app.classList.contains('rooms-open'))$m('back').click();
  $m(map[k][0]).click();
  if(k==='messages')app.classList.add('rooms-open');
 }
 schedule();return true
}
function editOrder(){
 const full=order().slice(),draft=full.slice();
 sheet(L('edit'),(body,d)=>{
  const list=node('div');
  const draw=()=>{list.replaceChildren();for(let i=0;i<draft.length;i++){const k=draft[i],row=node('div','mob-order-row'),label=node('span','',L(k));row.append(glyph(map[k][1]),label);
   for(const [delta,key,mark] of [[-1,'up','↑'],[1,'down','↓']]){const b=button(mark,()=>{const j=i+delta;if(j<0||j>=draft.length)return;[draft[i],draft[j]]=[draft[j],draft[i]];draw()});b.setAttribute('aria-label',L(key)+' '+L(k));b.disabled=i+delta<0||i+delta>=draft.length;row.append(b)}
   list.append(row)}};
  const save=button(L('save'),()=>{try{if(actor())localStorage.setItem(storageKey(),JSON.stringify([...draft,...def.filter(k=>!draft.includes(k))]))}catch{}d.close();signature='';schedule()},'primary');
  body.append(list,button(L('cancel'),()=>d.close()),save);draw()
 })
}
function more(){sheet(L('more'),(body,d)=>{for(const k of order()){const b=button('',()=>askNav(k),'mob-module-item');b.append(glyph(map[k][1]),node('span','',L(k)));if(active()===k)b.setAttribute('aria-current','page');body.append(b)}body.append(button(L('edit'),editOrder,'subtle-button'),button(L('help'),()=>{d.close();setTimeout(()=>{if(!window.DiceMobileGuides?.replay())hint(nav.lastElementChild,'navigation',L('hint'),true)},100)},'subtle-button'))})}
function hint(anchor,key,text,force=false){
 if(hintEl&&(!hintAnchor?.isConnected||!visible(hintAnchor)||!hintKey.startsWith('dice.mobile.hint.v1.'+actor()+'.')))dismissHint(false);
 if(!actor()||!visible(anchor)||hintEl)return false;
 const name='dice.mobile.hint.v1.'+actor()+'.'+key;
 try{if(!force&&localStorage.getItem(name))return false}catch{}
 const modal=anchor.closest('dialog[open]'),h=node('aside','mob-coachmark');h.setAttribute('role','note');h.dataset.guideKey=key;
 const actions=node('div','mob-coachmark-actions');actions.append(button(L('skip'),()=>dismissHint(true)),button(L('ok'),()=>dismissHint(true)));h.append(node('div','',text),actions);
 const meeting=key==='feature-v1-meetings'&&$m('mtg-center');
 if(!modal&&key.startsWith('feature-v1-')){h.dataset.guideLayout='inline';if(meeting)meeting.prepend(h);else{app.append(h);app.dataset.mobileGuide='true'}}else{(modal||document.body).append(h);if(modal&&typeof h.showPopover==='function'){h.setAttribute('popover','manual');try{h.showPopover()}catch{h.removeAttribute('popover')}}}
 hintEl=h;hintKey=name;hintAnchor=anchor;placeHint();return !!hintEl
 }
function placeHint(){if(!hintEl)return;const b=hintAnchor?.getBoundingClientRect();if(!hintAnchor?.isConnected||!visible(hintAnchor)||!b||!b.width||b.bottom<=0||b.top>=innerHeight){dismissHint(false);return}if(hintEl.dataset.guideLayout==='inline'){const q=hintEl.getBoundingClientRect();hintEl.dataset.arrow=b.bottom<=q.top+4?'up':'down';hintEl.style.setProperty('--hint-arrow',Math.max(14,Math.min(q.width-14,b.left+b.width/2-q.left))+'px');return}
 const x=Math.max(12,Math.min(innerWidth-hintEl.offsetWidth-12,b.left+b.width/2-hintEl.offsetWidth/2));const y=b.top>hintEl.offsetHeight+12?b.top-hintEl.offsetHeight-8:b.bottom+8;hintEl.style.left=x+'px';hintEl.style.top=Math.max(8,Math.min(innerHeight-hintEl.offsetHeight-8,y))+'px';hintEl.dataset.arrow=y<b.top?'down':'up';hintEl.style.setProperty('--hint-arrow',Math.max(14,Math.min(hintEl.offsetWidth-14,b.left+b.width/2-x))+'px')}
function dismissHint(remember=true){if(!hintEl)return;if(remember)try{localStorage.setItem(hintKey,'1')}catch{}hintEl.remove();delete app.dataset.mobileGuide;hintEl=hintKey=hintAnchor=null}
// Wait until the intended click has been dispatched before removing an in-flow guide.
 document.addEventListener('click',e=>{const shown=hintEl;if(!shown||shown.contains(e.target))return;const key=hintKey;try{localStorage.setItem(key,'1')}catch{}setTimeout(()=>{if(hintEl===shown)dismissHint(false)},0)},true);
 document.addEventListener('click',e=>{if(hintEl&&!hintEl.contains(e.target))dismissHint(true)});
window.addEventListener('resize',placeHint);window.addEventListener('scroll',placeHint,true);
function render(){
 queued=false;
 if(app.classList.contains('hidden')||!actor()){dismissHint(false);return}
 const current=active(),orderNow=order(),first=orderNow.slice(0,4),moreNeeded=orderNow.length>4;
 const taskDetail=current==='tasks'&&app.dataset.mobileTaskPage==='detail';
 const mailDetail=current==='mail'&&$m('phase2-workspace')?.dataset.mailReader==='true';
 const conversation=current==='messages'&&!app.classList.contains('rooms-open');
 app.dataset.mobileSubpage=String(conversation||taskDetail||mailDetail);
 const count=$m('nav-messages')?.querySelector('.nav-count,.count')?.textContent?.trim()||'';
 const next=JSON.stringify([current,orderNow,actor(),lang(),count]);
 heading.textContent=L(current);
 for(const [b,k] of [[profile,'account'],[search,'search'],[create,'new']]){b.title=L(k);b.setAttribute('aria-label',L(k))}
 if(signature!==next){
  signature=next;nav.replaceChildren();
  for(const k of first){const b=button('',()=>askNav(k),'mob-tab');b.dataset.module=k;b.setAttribute('aria-label',L(k));b.append(glyph(map[k][1]),node('span','',L(k)));if(k===current)b.setAttribute('aria-current','page');if(k==='messages'&&count)b.append(node('span','count',count));nav.append(b)}
  const b=button('',more,'mob-tab');b.dataset.module='more';b.setAttribute('aria-label',L('more'));b.append(glyph('more'),node('span','',L('more')));if(!first.includes(current))b.setAttribute('aria-current','page');nav.append(b)
 }
 if(!hintEl&&!pane?.open&&!document.querySelector('dialog[open]')&&!conversation&&!taskDetail&&!mailDetail&&current==='messages'&&!quickPending)hint(nav.lastElementChild,'navigation',L('hint'));
 if(quickPending&&authorized('tasks')){quickPending=false;const q=new URL(location.href);q.searchParams.delete('mobile_action');history.replaceState(null,'',q.pathname+q.search);askNav('tasks');void openTaskCreate()}
}
function schedule(){if(!queued){queued=true;requestAnimationFrame(render)}}
const observer=new MutationObserver(schedule);observer.observe(app,{attributes:true,attributeFilter:['class','data-nav','data-mobile-task-page']});observer.observe($m('phase2-workspace'),{attributes:true,attributeFilter:['data-mail-reader','class']});
const rail=$m('nav-messages')?.closest('.rail-menu');if(rail)observer.observe(rail,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','aria-current','aria-label','disabled'],characterData:true});
const outer=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n.nodeType===1&&n.id==='mtg-center'){observer.observe(n,{attributes:true,attributeFilter:['hidden']});schedule()}});outer.observe(document.body,{childList:true});
if($m('mtg-center'))observer.observe($m('mtg-center'),{attributes:true,attributeFilter:['hidden']});
document.addEventListener('dice-navigation-change',()=>{dismissHint(false);schedule()});
document.addEventListener('change',e=>{if(['ui-language','login-language','ui-theme'].includes(e.target.id)){signature='';schedule()}});
function back(){
 if(hintEl){dismissHint(true);return true}
 const d=[...document.querySelectorAll('dialog[open]')].filter(visible).at(-1);
 if(d){if(d.id==='settings-dialog'){$m('settings-close')?.click();return true}const ev=new Event('cancel',{cancelable:true});if(d.dispatchEvent(ev)&&d.open)d.close();return true}
 for(const [id,fn] of [['room-context-menu',()=>hideRoomMenu(true)],['message-menu',()=>hideMessageMenu(true)],['profile-menu',()=>closeNavigationPopovers()],['create-menu',()=>closeNavigationPopovers()]])if(visible($m(id))){fn();return true}
 if(visible($m('mtg-panel'))&&!$m('mtg-panel').classList.contains('minimized')){if(visible($m('mtg-side'))){$m('mtg-side-close')?.querySelector('button')?.click();return true}const b=$m('mtg-minimize');if(visible(b)){b.click();return true}if(visible($m('mtg-close'))){$m('mtg-close').click();return true}return true}
 if(visible($m('mtg-center'))){$m('mtg-center-close')?.click();schedule();return true}
 if(active()==='tasks'&&window.DiceMobileTaskGestures?.back())return true;
 if(active()==='tasks'&&window.DiceMobileTasks?.back())return true;
 if(active()==='mail'&&$m('phase2-workspace')?.dataset.mailReader==='true'){document.querySelector('.dm-reader-back')?.click();schedule();return true}
 if(active()==='calendar'&&window.DiceMobilePhase2?.back())return true;
 if(active()==='mail'&&window.DiceMobilePhase2?.back())return true;
 if(active()==='messages'&&!app.classList.contains('rooms-open')){if(typeof sidePanel!=='undefined'&&sidePanel){closeSidePanel();return true}$m('back')?.click();schedule();return true}
 if(active()!=='messages')return askNav('messages');
 return false
}
window.DiceMobile={node,button,ib,sheet,L,lang,actor,active,authorized,askNav,schedule,hint,dismissHint,closeSheet,back,refreshHint:placeHint};
window.diceMobileBack=back;
window.diceMobileQuickAdd=()=>{if(authorized('tasks')&&actor()){
 const d=document.querySelector('dialog[open]');if(d){if(d.id==='tasks-create-dialog')document.getElementById('tasks-title')?.focus();else notify(L('unavailable'));return true}
 askNav('tasks');void openTaskCreate();return true
 }quickPending=true;return false};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]')&&back()){e.preventDefault();e.stopPropagation()}});
schedule();
})();
