(()=>{
const M=window.DiceMobile;if(!M)return;
const app=document.getElementById('app'),list=document.getElementById('rooms'),mode=document.getElementById('room-mode'),menu=document.getElementById('room-context-menu');
const bar=M.node('nav');bar.id='mobile-chat-filters';bar.setAttribute('aria-label','Chat filters');
document.getElementById('message-list-panel').querySelector('.sidebar-head').after(bar);
const filters=[['all','Chats'],['unread','Unread'],['mentions','Mentions'],['group','Groups'],['direct','DMs'],['flagged','Flagged']];
let stamp='';
function paint(){const f=JSON.stringify([mode.value,M.lang(),Array.from(mode.options).map(o=>[o.value,o.textContent])]);if(f===stamp)return;stamp=f;bar.replaceChildren();
 for(const [key,label] of [...filters,...Array.from(mode.options).filter(o=>o.value.startsWith('label-')).map(o=>[o.value,o.textContent])]){
  const b=M.button(key.startsWith('label-')?label:t(label),()=>{selectRoomFilter(key);paint()});b.setAttribute('aria-pressed',String(mode.value===key));bar.append(b)
 }}
new MutationObserver(paint).observe(list,{childList:true});
new MutationObserver(paint).observe(mode,{childList:true,subtree:true,characterData:true});
mode.addEventListener('change',paint);document.addEventListener('dice-navigation-change',paint);
document.addEventListener('change',e=>{if(e.target.id==='ui-language'){stamp='';paint()}});
let gesture=null,blockedUntil=0,lastTouch=0;
function clear(){if(gesture?.timer)clearTimeout(gesture.timer);gesture=null}
function context(g,x,y,quick=false){
 const r=rooms.find(r=>r.id===g.id);if(!r||!g.el.isConnected)return;
 blockedUntil=performance.now()+700;showRoomMenu(r,x,y,g.el);
 if(quick){const box=g.el.getBoundingClientRect();menu.dataset.mobileSwipe='true';menu.style.setProperty('--mobile-swipe-y',Math.max(0,Math.min(innerHeight-68,box.top))+'px');menu.style.setProperty('--mobile-swipe-height',Math.max(58,Math.min(90,box.height))+'px')}
}
list.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch'||e.button!==0)return;
 const el=e.target.closest('.room[data-room]');if(!el)return;clear();lastTouch=performance.now();
 const g={id:el.dataset.room,el,x:e.clientX,y:e.clientY,pointer:e.pointerId,fired:false,horizontal:false};
 g.timer=setTimeout(()=>{if(gesture!==g)return;g.fired=true;context(g,g.x,g.y)},550);gesture=g;
});
list.addEventListener('pointermove',e=>{
 const g=gesture;if(!g||g.pointer!==e.pointerId)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.hypot(dx,dy)>12){clearTimeout(g.timer);g.timer=null;if(g.fired){hideRoomMenu();g.fired=false}}
 if(Math.abs(dy)>25&&Math.abs(dy)>Math.abs(dx)){clear();return}
 if(Math.abs(dx)>16)g.horizontal=true;
});
list.addEventListener('pointerup',e=>{
 const g=gesture;if(!g||g.pointer!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;lastTouch=performance.now();clear();
 if(g.horizontal||Math.abs(dx)>16){if(g.fired)hideRoomMenu();blockedUntil=performance.now()+700;if(dx<-64&&Math.abs(dy)<35)context(g,e.clientX,e.clientY,true);e.preventDefault()}
 else if(g.fired)blockedUntil=performance.now()+700;
});
list.addEventListener('pointercancel',()=>{if(gesture?.fired)hideRoomMenu();clear()});
// The touch recognizer owns mobile long press. Prevent Chromium's synthetic
// contextmenu from opening a second, generic menu after a swipe.
list.addEventListener('contextmenu',e=>{if(e.pointerType==='touch'||performance.now()-lastTouch<1100){e.preventDefault();e.stopImmediatePropagation()}},true);
list.addEventListener('scroll',()=>{if(menu.dataset.mobileSwipe==='true')hideRoomMenu()},{passive:true});
list.addEventListener('click',e=>{if(performance.now()<blockedUntil&&e.target.closest('.room')){e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('dice-navigation-change',()=>{clear();if(app.dataset.nav==='contacts')app.classList.add('rooms-open');M.schedule()});
paint();
})();

// Search within the already authorized people list, without changing selected recipients.
(()=>{
const M=window.DiceMobile,dialog=document.getElementById('new-chat-dialog'),list=document.getElementById('people-list');if(!M||!dialog||!list)return;
const words={en:{search:'Find a person',selected:'Selected',empty:'No matching people',clear:'Clear search'},ko:{search:'직원 검색',selected:'선택한 직원',empty:'검색 결과 없음',clear:'검색 지우기'},vi:{search:'Tìm người',selected:'Đã chọn',empty:'Không tìm thấy người phù hợp',clear:'Xóa tìm kiếm'}};
const l=k=>(words[M.lang()]||words.en)[k],bar=M.node('div','mobile-people-search'),input=document.createElement('input'),summary=M.node('p','note'),empty=M.node('p','note');
input.type='search';input.maxLength=120;input.id='mobile-people-search';summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');empty.setAttribute('role','status');
const clear=M.button(l('clear'),()=>{input.value='';paint();input.focus()},'subtle-button');bar.append(input,clear,summary);list.before(bar);list.after(empty);
function fold(x){return String(x||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase().trim()}
function paint(){
 input.placeholder=l('search');input.setAttribute('aria-label',l('search'));clear.textContent=l('clear');
 const q=fold(input.value),selected=[];let matched=0;
 for(const row of list.querySelectorAll('label')){const checkbox=row.querySelector('input');if(!checkbox)continue;const name=row.querySelector('span')?.textContent||row.textContent;
  row.hidden=!!q&&!fold(name).includes(q)&&!fold(checkbox.value).includes(q);if(!row.hidden)matched++;if(checkbox.checked)selected.push(name);
 }
 summary.textContent=l('selected')+' ('+selected.length+')'+(selected.length?' — '+selected.join(', '):'');empty.textContent=l('empty');empty.hidden=!list.childElementCount||matched>0;
}
input.addEventListener('input',paint);list.addEventListener('change',paint);new MutationObserver(paint).observe(list,{childList:true});
new MutationObserver(()=>{if(dialog.open){input.value='';paint()}}).observe(dialog,{attributes:true,attributeFilter:['open']});
document.addEventListener('dice-language-change',paint);paint();
})();
