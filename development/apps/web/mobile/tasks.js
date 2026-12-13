(()=>{
const M=window.DiceMobile;if(!M)return;
const $m=id=>document.getElementById(id),app=$m('app'),main=$m('tasks-main'),form=$m('tasks-create-form'),dialog=$m('tasks-create-dialog'),sidebar=$m('tasks-sidebar');if(!main||!form)return;
const copy={en:{browse:'Browse',back:'Back to tasks',add:'Add task',phrase:'Date expression (Vietnam time)',preview:'Interpret date',apply:'Use for deadline / check date',invalid:'Enter a date and unambiguous time, e.g. tomorrow 3 pm or 2026-12-10 15:00.',confirm:'Discard changes?',review:'Confirm the deadline type and time before saving.'},ko:{browse:'찾아보기',back:'업무 목록',add:'업무 추가',phrase:'자연어 일정 (베트남 시간)',preview:'일정 해석',apply:'기한 / 확인일에 적용',invalid:'내일 오후 3시 또는 2026-12-10 15:00처럼 날짜와 명확한 시간을 입력하세요.',confirm:'작성 내용을 폐기할까요?',review:'저장 전 기한 유형과 해석된 시각을 확인하세요.'},vi:{browse:'Duyệt',back:'Danh sách công việc',add:'Thêm công việc',phrase:'Ngày giờ tự nhiên (giờ Việt Nam)',preview:'Xem ngày giờ',apply:'Áp dụng cho hạn / ngày kiểm tra',invalid:'Nhập ngày và giờ rõ ràng, ví dụ ngày mai 15h hoặc 2026-12-10 15:00.',confirm:'Bỏ thay đổi?',review:'Kiểm tra loại hạn và thời gian trước khi lưu.'}};
const l=k=>(copy[M.lang()]||copy.en)[k];
const tools=M.node('nav');tools.id='mobile-task-controls';main.querySelector('.header').after(tools);
const filterLabels={en:'Display and filters',ko:'보기 및 필터',vi:'Hiển thị và bộ lọc'};
 const filterToggle=M.ib('filter',filterLabels[M.lang()]||filterLabels.en,()=>{const open=main.dataset.mobileTaskFilters!=='true';main.dataset.mobileTaskFilters=String(open);filterToggle.setAttribute('aria-expanded',String(open))});filterToggle.id='mobile-task-filter-toggle';filterToggle.setAttribute('aria-expanded','false');filterToggle.setAttribute('aria-controls','tasks-list-tools');main.querySelector('.header .room-tools').prepend(filterToggle);
 const backButton=M.ib('back',l('back'),()=>back());backButton.id='mobile-task-detail-back';main.querySelector('.header-main').prepend(backButton);
async function createInContext(){
  if(taskBusy||dialog.open)return;
  const selectedCategory=typeof taskFilter==='string'&&taskFilter.startsWith('project:')?taskFilter.slice(8):null;
  const category=taskView?.categories?.find(c=>c.id===selectedCategory);
  await openTaskCreate(null,category?.project_id?{projectId:category.project_id}:{});
  if(dialog.open&&category&&[...$m('tasks-category').options].some(o=>o.value===category.id))$m('tasks-category').value=category.id
 }
 const fab=M.ib('plus',l('add'),()=>void createInContext());fab.id='mobile-task-fab';main.append(fab);
const browse=document.createElement('dialog');browse.id='mobile-task-browse';browse.className='mob-sheet';
const head=M.node('header','mob-sheet-head');const title=M.node('h2','',l('browse'));head.append(title,M.ib('close',M.L('close'),()=>browse.close()));browse.append(head,sidebar);document.body.append(browse);
sidebar.addEventListener('click',e=>{if(e.target.closest('[data-task-browse-nav=true]')&&browse.open){queueMicrotask(()=>{if(browse.open)browse.close();setPage('list');renderControls()})}});
const browseSearch=document.createElement('input');browseSearch.type='search';browseSearch.id='mobile-task-browse-search';browseSearch.maxLength=100;
 const browseCopy={en:{search:'Find projects, views or templates',none:'No matching items'},ko:{search:'프로젝트·보기·템플릿 검색',none:'검색 결과 없음'},vi:{search:'Tìm dự án, chế độ xem hoặc mẫu',none:'Không tìm thấy mục phù hợp'}};
 const bl=k=>(browseCopy[M.lang()]||browseCopy.en)[k],browseEmpty=M.node('p','note');browseEmpty.setAttribute('role','status');browseEmpty.hidden=true;
 head.after(browseSearch,browseEmpty);
 function filterBrowse(){
  browseSearch.placeholder=bl('search');browseSearch.setAttribute('aria-label',bl('search'));
  const q=browseSearch.value.trim().normalize('NFC').toLocaleLowerCase();let found=0;
  for(const group of sidebar.querySelectorAll('#tasks-filters,#tasks-projects'))for(const row of group.children){
   if(row.matches('h3')){row.hidden=!!q;continue}
   const matches=!q||row.textContent.normalize('NFC').toLocaleLowerCase().includes(q);row.hidden=!matches;if(matches)found++;
  }
  browseEmpty.textContent=bl('none');browseEmpty.hidden=!q||found>0;
 }
 browseSearch.addEventListener('input',filterBrowse);
 new MutationObserver(filterBrowse).observe(sidebar,{childList:true,subtree:true});
 function setPage(page){app.dataset.mobileTaskPage=page;M.schedule()}
let sig='',opened=false;
function renderControls(){
 const label=M.lang(),key=typeof taskFilter==='string'?taskFilter:'all',s=JSON.stringify([label,key]);filterToggle.setAttribute('aria-label',filterLabels[label]||filterLabels.en);filterToggle.title=filterLabels[label]||filterLabels.en;if(s===sig)return;sig=s;tools.replaceChildren();
 for(const [k,name] of [['all','My tasks'],['today','Today'],['upcoming','Upcoming'],['assigned-to','Assigned to me'],['assigned-by','Assigned by me']]){
  const b=M.button(t(name),()=>{if(taskBusy)return;taskFilter=k;taskSelected=null;setPage('list');refreshTaskQuery();renderControls()});b.setAttribute('aria-pressed',String(key===k));tools.append(b)
 }
 const b=M.button(l('browse'),()=>{title.textContent=l('browse');browseSearch.value='';filterBrowse();browse.showModal()});b.setAttribute('aria-label',l('browse'));tools.append(b);
 backButton.setAttribute('aria-label',l('back'));fab.setAttribute('aria-label',l('add'))
}
function back(){if(browse.open){browse.close();return true}if(main.dataset.mobileTaskFilters==='true'&&app.dataset.mobileTaskPage!=='detail'){main.dataset.mobileTaskFilters='false';filterToggle.setAttribute('aria-expanded','false');return true}if(app.dataset.mobileTaskPage==='detail'){if(typeof taskEditing==='function'&&taskEditing()&&!confirm(l('confirm')))return true;taskSelected=null;setPage('list');if(taskView){renderTaskView();if(nativeTasksEnabled)refreshTaskQuery()}return true}return false}
$m('tasks-list').addEventListener('click',e=>{if(e.target.closest('.task-row')&&!taskBusy){opened=true;setPage('detail')}},true);
const originalDetail=renderTaskDetail;
renderTaskDetail=function(row){originalDetail(row);if(app.dataset.nav==='tasks'){if(row&&(opened||app.dataset.mobileTaskPage==='detail'||taskFilter==='linked'))setPage('detail');else if(!row)setPage('list')}opened=false;renderControls()};
document.addEventListener('dice-navigation-change',()=>{if(app.dataset.nav==='tasks'){if(!taskSelected)setPage('list');renderControls()}else if(browse.open)browse.close();M.schedule()});
const review=M.node('section');review.id='mobile-date-review';const label=M.node('label','',l('phrase'));const expression=document.createElement('input');expression.id='mobile-date-expression';expression.type='text';expression.maxLength=80;expression.setAttribute('aria-label',l('phrase'));label.htmlFor=expression.id;
const dateText={en:{assumption:'Assumed afternoon for Korean work time. Confirm before saving.',use:'Use date and remove date phrase',literal:'Keep as text'},ko:{assumption:'업무 시간 기준 오후로 해석했습니다. 저장 전에 확인하세요.',use:'기한 적용 및 날짜 문구 제거',literal:'문구 그대로 유지'},vi:{assumption:'Giả định buổi chiều theo giờ làm việc. Xác nhận trước khi lưu.',use:'Dùng ngày giờ và bỏ cụm từ ngày',literal:'Giữ nguyên văn bản'}};
 const dt=k=>(dateText[M.lang()]||dateText.en)[k];
 function summary(p){return p.local.replace('T',' ')+' · UTC+07:00 — '+(p.assumption?dt('assumption')+' ': '')+l('review')}
 function applyDeadline(p){$m('tasks-preset').value='custom';$m('tasks-preset').onchange();$m('tasks-custom').value=p.local;$m('tasks-custom').dispatchEvent(new Event('change',{bubbles:true}))}
 const output=M.node('p','note',l('review'));output.setAttribute('role','status');
let proposed=null;
const interpret=M.button(l('preview'),()=>{proposed=DiceMobileDate.parse(expression.value);output.textContent=proposed.ok?summary(proposed):l('invalid');apply.disabled=!proposed.ok});
const apply=M.button(l('apply'),()=>{if(!proposed?.ok)return;applyDeadline(proposed);output.textContent=summary(proposed)},'subtle-button');apply.disabled=true;
expression.addEventListener('input',()=>{proposed=null;apply.disabled=true;output.textContent=l('review')});
// Explicit time is required even when a quick day is chosen. Never write a
 // date-only or guessed time to the mandatory DICE deadline.
 const dateLabels={en:{pick:'Choose date and time',today:'Today',tomorrow:'Tomorrow',weekend:'This weekend',nextweek:'Next Monday',date:'Date',time:'Time (Vietnam)',use:'Apply date and time',past:'Choose a future date and time.'},ko:{pick:'날짜와 시간 선택',today:'오늘',tomorrow:'내일',weekend:'이번 주말',nextweek:'다음 월요일',date:'날짜',time:'시간 (베트남)',use:'날짜 및 시간 적용',past:'미래의 날짜와 시간을 선택하세요.'},vi:{pick:'Chọn ngày và giờ',today:'Hôm nay',tomorrow:'Ngày mai',weekend:'Cuối tuần này',nextweek:'Thứ Hai tới',date:'Ngày',time:'Giờ (Việt Nam)',use:'Áp dụng ngày giờ',past:'Chọn ngày và giờ trong tương lai.'}};
 const dl=k=>(dateLabels[M.lang()]||dateLabels.en)[k];
 const picker=M.node('details','mobile-task-date-picker');picker.id='mobile-task-date-picker';
 const pickTitle=M.node('summary','',dl('pick')),days=M.node('div','mobile-date-days');
 const date=document.createElement('input'),time=document.createElement('input');date.type='date';time.type='time';date.id='mobile-task-date';time.id='mobile-task-time';
 const dateLabel=M.node('label','',dl('date')),timeLabel=M.node('label','',dl('time'));dateLabel.htmlFor=date.id;timeLabel.htmlFor=time.id;
 const dayButtons=[];for(const key of ['today','tomorrow','weekend','nextweek']){
  const b=M.button(dl(key),()=>{date.value=DiceMobileDate.quickDay(key);validatePick()},'subtle-button');b.dataset.quickDay=key;dayButtons.push(b);days.append(b)
 }
 const picked=M.node('p','note');picked.setAttribute('role','status');
 const usePick=M.button(dl('use'),()=>{if(!validatePick())return;const p=DiceMobileDate.parse(date.value+' '+time.value);if(!p.ok)return;applyDeadline(p);output.textContent=summary(p)},'primary');usePick.disabled=true;
 function validatePick(){const p=date.value&&time.value?DiceMobileDate.parse(date.value+' '+time.value):null;const valid=!!(p?.ok&&+new Date(p.local+'+07:00')>Date.now());usePick.disabled=!valid;picked.textContent=p?.ok?(valid?summary(p):dl('past')):'';return valid}
 date.addEventListener('input',validatePick);time.addEventListener('input',validatePick);
 picker.append(pickTitle,days,dateLabel,date,timeLabel,time,usePick,picked);
 review.append(label,expression,interpret,output,apply);const custom=$m('tasks-custom');(custom.closest('.form-field')||custom).after(review,picker);
const titleInput=$m('tasks-title'),titleProposal=M.node('section');titleProposal.id='mobile-title-date-proposal';titleProposal.hidden=true;
 (titleInput.closest('.form-field')||titleInput).after(titleProposal);
 let ignoredTitle='';
 function renderTitleProposal(){
  const q=DiceMobileDate.suffix(titleInput.value);titleProposal.replaceChildren();titleProposal.hidden=!q||ignoredTitle===titleInput.value;if(titleProposal.hidden)return;
  const message=M.node('p','note',q.phrase+' → '+summary(q.proposal));message.setAttribute('role','status');
  const use=M.button(dt('use'),()=>{if(titleInput.value!==q.original)return;applyDeadline(q.proposal);titleInput.value=q.title;ignoredTitle='';renderTitleProposal();output.textContent=summary(q.proposal)},'primary');
  const literal=M.button(dt('literal'),()=>{ignoredTitle=titleInput.value;renderTitleProposal()},'subtle-button');
  titleProposal.append(message,use,literal)
 }
 titleInput.addEventListener('input',()=>{ignoredTitle='';renderTitleProposal()});
 let initial='',guarding=false;
const snapshot=()=>JSON.stringify([...form.querySelectorAll('input,textarea,select')].map(e=>[e.id,e.type==='checkbox'?e.checked:e.value]));
const observer=new MutationObserver(()=>{if(dialog.open&&!guarding){guarding=true;expression.value='';apply.disabled=true;proposed=null;output.textContent=l('review');label.textContent=l('phrase');expression.setAttribute('aria-label',l('phrase'));interpret.textContent=l('preview');apply.textContent=l('apply');ignoredTitle='';renderTitleProposal();picker.open=false;date.value='';time.value='';dateLabel.textContent=dl('date');timeLabel.textContent=dl('time');pickTitle.textContent=dl('pick');usePick.textContent=dl('use');for(const b of dayButtons)b.textContent=dl(b.dataset.quickDay);validatePick();initial=snapshot();}else if(!dialog.open){guarding=false;initial='';titleProposal.hidden=true;if(app.dataset.nav==='tasks'&&taskSelected){setPage('detail');}}});observer.observe(dialog,{attributes:true,attributeFilter:['open']});
function allowClose(){return !guarding||snapshot()===initial||confirm(l('confirm'))}
dialog.addEventListener('cancel',e=>{if(!allowClose())e.preventDefault()});
dialog.addEventListener('click',e=>{if(e.target.closest('#tasks-create-close,#tasks-create-cancel')&&!allowClose()){e.preventDefault();e.stopImmediatePropagation()}},true);
window.DiceMobileTasks={back,createInContext};
renderControls();setPage('list');
})();
