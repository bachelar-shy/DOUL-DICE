(()=>{
const M=window.DiceMobile,root=document.getElementById('phase2-workspace');if(!M||!root)return;
const labels={en:{calendar:'Calendars',mail:'Folders',compose:'Compose',guest:'Add participants to invite them to this event. Review availability before saving.'},ko:{calendar:'캘린더 목록',mail:'메일함',compose:'작성',guest:'참석자를 추가하여 일정에 초대하세요. 저장 전 가능 시간을 확인하세요.'},vi:{calendar:'Danh sách lịch',mail:'Thư mục',compose:'Soạn thư',guest:'Thêm người tham dự và kiểm tra thời gian rảnh trước khi lưu.'}};
const l=k=>(labels[M.lang()]||labels.en)[k];
function toggle(key,b){const state=root.dataset[key]!=='true';root.dataset[key]=String(state);b.setAttribute('aria-expanded',String(state))}
function back(){for(const key of ['mobileCalendarSidebar','mobileMailFolders'])if(root.dataset[key]==='true'){root.dataset[key]='false';root.querySelectorAll('.mobile-drawer-toggle').forEach(b=>b.setAttribute('aria-expanded','false'));return true}return false}
function enhance(){
 const calendar=root.querySelector('.dc-header');
 if(calendar&&!calendar.querySelector('.mobile-drawer-toggle')){const b=M.button(l('calendar'),()=>toggle('mobileCalendarSidebar',b),'mobile-drawer-toggle');b.setAttribute('aria-expanded','false');calendar.prepend(b)}
 const mail=root.querySelector('.dm-native-header');
 if(mail&&!mail.querySelector('.mobile-drawer-toggle')){const b=M.button(l('mail'),()=>toggle('mobileMailFolders',b),'mobile-drawer-toggle');b.setAttribute('aria-expanded','false');const compose=M.button(l('compose'),()=>root.querySelector('.dm-native-folders .dm-primary')?.click(),'primary');mail.prepend(b);mail.append(compose)}
}
new MutationObserver(enhance).observe(root,{childList:true,subtree:true});
root.addEventListener('click',e=>{if(e.target.closest('.dm-native-folders button:not(.dm-primary)')){root.dataset.mobileMailFolders='false';root.querySelector('.dm-native-header .mobile-drawer-toggle')?.setAttribute('aria-expanded','false')}},true);
document.addEventListener('dice-navigation-change',()=>{root.dataset.mobileCalendarSidebar='false';root.dataset.mobileMailFolders='false'});
window.DiceMobilePhase2={back};enhance();
})();
