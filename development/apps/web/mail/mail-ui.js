// DICE module mount; the host supplies its existing authenticated API client.
// This preview does not create an account, store credentials or activate a provider.
const labels={
 en:{mail:'Mail',inbox:'Inbox',sent:'Sent',drafts:'Drafts',archive:'Archive',trash:'Trash',spam:'Spam',all:'All mail',search:'Search mail',compose:'Compose',loading:'Loading…',empty:'No messages',choose:'Select a message',noAccount:'No connected mailbox',error:'Unable to load mail',read:'Mark read',unread:'Mark unread',star:'Star',unstar:'Unstar',from:'From',to:'To',cc:'Cc',bcc:'Bcc',subject:'Subject',body:'Message',save:'Save draft',cancel:'Cancel',close:'Close',share:'Share to chat',details:'Open email',assistant:'Mail Assistant',more:'More',unavailable:'Unavailable',preview:'Shared email',draftSaved:'Draft saved',invalid:'Check the draft and mailbox permissions.',fixture:'External delivery is not enabled.'},
 ko:{mail:'이메일',inbox:'받은편지함',sent:'보낸편지함',drafts:'임시보관함',archive:'보관함',trash:'휴지통',spam:'스팸',all:'전체 메일',search:'메일 검색',compose:'작성',loading:'불러오는 중…',empty:'메일 없음',choose:'메일을 선택하세요.',noAccount:'연결된 메일 계정 없음',error:'메일을 불러올 수 없습니다.',read:'읽음으로 표시',unread:'읽지 않음으로 표시',star:'별표',unstar:'별표 해제',from:'보낸 사람',to:'받는 사람',cc:'참조',bcc:'숨은 참조',subject:'제목',body:'본문',save:'임시 저장',cancel:'취소',close:'닫기',share:'채팅에 공유',details:'이메일 열기',assistant:'Mail Assistant',more:'더보기',unavailable:'사용할 수 없음',preview:'공유된 이메일',draftSaved:'임시 저장 완료',invalid:'초안 및 메일함 권한을 확인하세요.',fixture:'외부 메일 발송이 활성화되지 않았습니다.'},
 vi:{mail:'Thư',inbox:'Hộp thư đến',sent:'Đã gửi',drafts:'Bản nháp',archive:'Lưu trữ',trash:'Thùng rác',spam:'Thư rác',all:'Tất cả thư',search:'Tìm kiếm thư',compose:'Soạn thư',loading:'Đang tải…',empty:'Không có thư',choose:'Chọn một thư',noAccount:'Chưa kết nối hộp thư',error:'Không thể tải thư',read:'Đánh dấu đã đọc',unread:'Đánh dấu chưa đọc',star:'Gắn sao',unstar:'Bỏ sao',from:'Từ',to:'Đến',cc:'Cc',bcc:'Bcc',subject:'Chủ đề',body:'Nội dung',save:'Lưu bản nháp',cancel:'Hủy',close:'Đóng',share:'Chia sẻ vào chat',details:'Mở thư',assistant:'Mail Assistant',more:'Thêm',unavailable:'Không khả dụng',preview:'Thư đã chia sẻ',draftSaved:'Đã lưu bản nháp',invalid:'Kiểm tra bản nháp và quyền.',fixture:'Chưa bật gửi thư ra ngoài.'}
};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
function mailDialog(label,cls='dm-compose'){
 const dialog=node('dialog',undefined,cls);
 dialog.setAttribute('aria-label',label);
 return dialog;
}
const button=(s,fn,cls)=>{const b=node('button',s,cls);b.type='button';b.addEventListener('click',fn);return b};
// Compact reader controls. The original geometry is observed; these accessible
// independent SVG glyphs intentionally do not reproduce the vendor's assets.
const readerGlyphs={
 settings:'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2.1 2.1 M16.3 16.3l2.1 2.1 M5.6 18.4l2.1-2.1 M16.3 7.7l2.1-2.1 M12 6a6 6 0 1 0 .01 12A6 6 0 0 0 12 6z M12 9a3 3 0 1 0 .01 6A3 3 0 0 0 12 9z',
 read:'M3 6h18v12H3z M3 6l9 7 9-7',unread:'M3 11l9-7 9 7v9H3z M3 11l9 6 9-6',star:'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z',
 move:'M3 6h7l2 2h9v11H3z M12 11v5 M9 13.5h6',thread:'M4 5h16v11H9l-5 4z M8 9h8 M8 12h5',
 share:'M12 3v12 M7 8l5-5 5 5 M4 12v8h16v-8',link:'M10 7l2-2a4 4 0 0 1 6 6l-3 3 M14 17l-2 2a4 4 0 0 1-6-6l3-3 M9 15l6-6',
 label:'M3 5h8l10 10-6 6L3 9z M7 8h.1',folder:'M3 6h7l2 2h9v11H3z M10 13h6 M14 10l3 3-3 3',
 classify:'M4 5h16 M7 12h10 M10 19h4 M5 3v4 M14 10v4 M12 17v4',
 reply:'M9 5l-6 6 6 6 M3 11h10c5 0 8 3 8 7',reply_all:'M7 5l-6 6 6 6 M12 5l-6 6 6 6 M6 11h7c5 0 8 3 8 7',
 forward:'M15 5l6 6-6 6 M21 11H11c-5 0-8 3-8 7'};
function readerIcon(key){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'17',height:'17',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);
 p.setAttribute('d',readerGlyphs[key]??readerGlyphs.thread);svg.append(p);return svg
}
function iconAction(key,label,fn,{pressed}={}){
 const b=button('',fn,'dm-reader-icon');b.title=label;b.setAttribute('aria-label',label);b.dataset.readerAction=key;b.append(readerIcon(key));
 if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));return b
}
const stamp=(value,locale)=>{if(!value||!Number.isFinite(Date.parse(value)))return '';return new Intl.DateTimeFormat(locale==='ko'?'ko-KR':locale==='vi'?'vi-VN':'en-US',{dateStyle:'short',timeStyle:'short'}).format(new Date(value))};
const attachmentLabel=locale=>locale==='ko'?'첨부파일':locale==='vi'?'Tệp đính kèm':'Attachments';
function attachmentList(items,{locale,api,path}){
 const out=node('section',undefined,'dm-attachments');if(!items?.length)return out;
 out.append(node('h4',attachmentLabel(locale)));
 for(const a of items){
  const row=node('div',undefined,'dm-card-meta'),info=node('span',a.name+' · '+Math.ceil(a.size/1024)+' KB');
  row.append(info);
  if(a.scanState&&a.scanState!=='clean')row.append(node('span',locale==='ko'?'검사 미통과':locale==='vi'?'Chưa qua kiểm tra':'Scan unavailable or blocked'));
  if(api&&path&&(!a.scanState||a.scanState==='clean')){const b=button(locale==='ko'?'저장':locale==='vi'?'Tải xuống':'Download',async()=>{
   b.disabled=true;try{const r=await api('GET',path+'/'+encodeURIComponent(a.id));if(r.fixtureOnly!==true||r.id!==a.id||r.sha256!==a.sha256)throw Error('Attachment mismatch');
    const bytes=Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0));if(bytes.length!==a.size)throw Error('Attachment size mismatch');
    const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');if(digest!==a.sha256)throw Error('Attachment digest mismatch');
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'})),link=node('a');link.href=url;link.download=a.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
   }catch{info.textContent=a.name+' · '+(labels[locale]??labels.en).unavailable}finally{b.disabled=false}
  });row.append(b)}
  out.append(row)
 }
 return out
}
// Card receives a capability-gated DTO, never a raw provider message or HTML.
export function renderMailCard(value,{locale='en',onOpen,onShare,onMore}={}){
 const t=labels[locale]??labels.en,card=node('article',undefined,'dm-card'),bot=value?.kind==='mail_assistant';
 card.dataset.kind=bot?'assistant':'share';card.setAttribute('aria-label',bot?t.assistant:t.preview);
 if(!value||value.revoked){card.append(node('div',t.unavailable,'dm-card-unavailable'));return card}
 const title=button(value.subject||t.preview,()=>onOpen?.(value),'dm-card-title');title.disabled=!onOpen;
 const inner=node('div',undefined,'dm-card-inner'),preview=node('p',value.preview??'','dm-card-preview'),meta=node('div',undefined,'dm-card-meta');
 meta.append(node('span',t.from+': '+(value.sender??'')),node('time',stamp(value.receivedAt,locale)));
 inner.append(preview,meta);card.append(title,inner);if(value.note)card.append(node('p',value.note,'dm-card-note'));if(value.attachments?.length)card.append(attachmentList(value.attachments,{locale}));
 if(onShare||onMore){const actions=node('div',undefined,'dm-card-actions');if(onShare)actions.append(button(t.share,()=>onShare(value)));if(onMore){const more=button('…',()=>onMore(value),'dm-card-more');more.setAttribute('aria-label',t.more);actions.append(more)}card.append(actions)}
 return card
}
// Up to ten explicitly selected eligible targets. No inferred recipient mapping.
export function openMailSharePicker(root,{message,api,targets,locale='en',onShared=()=>{},loadDirectory=null}){
 const t=labels[locale]??labels.en;
 const copy=locale==='ko'?{target:'공유 대상',selected:'선택된 대상',search:'채팅방 검색',scope:'선택한 채팅방에 이메일을 공유합니다.',note:'메시지 남기기',retry:'공유 결과를 확인할 수 없습니다. 동일한 요청을 다시 시도하세요.'}:locale==='vi'?{target:'Người nhận',selected:'Đã chọn',search:'Tìm cuộc trò chuyện',scope:'Chia sẻ thư vào các cuộc trò chuyện đã chọn.',note:'Để lại tin nhắn',retry:'Không xác nhận được kết quả. Thử lại cùng yêu cầu.'}:{target:'Share to',selected:'Selected chats',search:'Search chats',scope:'Share the email with the selected chats.',note:'Leave a message',retry:'Could not confirm the result. Retry the same request.'};
 const d=mailDialog(t.share,'dm-share-picker'),h=node('h3',t.share),search=node('input'),columns=node('div',undefined,'dm-share-columns'),list=node('div',undefined,'dm-share-list'),selected=node('div',undefined,'dm-share-selected'),preview=node('p',message.subject,'dm-share-subject'),footer=node('footer'),error=node('p',undefined,'dm-error'),note=node('textarea');
 error.setAttribute('role','alert');search.type='search';search.placeholder=copy.search;search.setAttribute('aria-label',copy.search);
 note.placeholder=copy.note;note.setAttribute('aria-label',copy.note);note.maxLength=2000;note.rows=2;
 const chosen=new Map(),attachmentIds=new Set(),attach=node('section',undefined,'dm-attachments');
 if(message.attachments?.length){attach.append(node('h4',attachmentLabel(locale)));for(const a of message.attachments){const l=node('label',undefined,'dm-share-option'),cb=node('input');cb.type='checkbox';cb.disabled=!!a.scanState&&a.scanState!=='clean';cb.onchange=()=>{if(cb.checked)attachmentIds.add(a.id);else attachmentIds.delete(a.id)};l.append(cb,node('span',a.name));attach.append(l)}}
 let busy=false,submitted=false,operationId=crypto.randomUUID(),payload=null,newGroup=false,people=[],groupName=node('input'),confirmAudience=node('input');
 const tr=(en,ko,vi)=>locale==='ko'?ko:locale==='vi'?vi:en;groupName.maxLength=100;groupName.placeholder=tr('New chat name','새 채팅방 이름','Tên cuộc trò chuyện mới');groupName.setAttribute('aria-label',groupName.placeholder);confirmAudience.type='checkbox';const confirmLabel=node('label');confirmLabel.append(confirmAudience,node('span',tr('I reviewed the selected people','선택한 구성원을 확인했습니다','Đã kiểm tra người nhận')));const groupFields=node('div');groupFields.append(groupName,confirmLabel);groupFields.hidden=true;let toggle=null;
 const send=button(t.share,async()=>{
  if(!chosen.size||busy||newGroup&&(!groupName.value.trim()||!confirmAudience.checked))return;
  if(!submitted){payload={sourceVersion:message.sourceVersion,...(newGroup?{newGroup:{name:groupName.value.trim(),memberIds:[...chosen.keys()],confirmAudience:true}}:{targets:[...chosen.values()].map(x=>({roomId:x.id,membershipEpoch:x.membershipEpoch}))}),note:note.value,attachmentIds:[...attachmentIds],confirmScope:true};submitted=true}
  busy=true;cancel.disabled=true;error.textContent='';draw();
  try{const result=await api('POST','/mail/messages/'+message.id+'/shares',payload,{idempotencyKey:operationId});d.close();onShared(result)}
  catch{busy=false;cancel.disabled=false;error.textContent=copy.retry;draw()}
 },'dm-primary');
 const cancel=button(t.cancel,()=>d.close());
 function draw(){
  list.replaceChildren(node('h4',copy.target));
  const max=newGroup?20:10;for(const v of (newGroup?people:targets).filter(x=>x.name.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))){
   const l=node('label',undefined,'dm-share-option'),input=node('input');input.type='checkbox';input.checked=chosen.has(v.id);input.disabled=submitted||!input.checked&&chosen.size>=max;
   input.onchange=()=>{if(input.checked&&chosen.size<max)chosen.set(v.id,v);else if(!input.checked)chosen.delete(v.id);draw()};
   l.append(input,node('span',v.name));list.append(l)
  }
  selected.replaceChildren(node('h4',copy.selected+' ('+chosen.size+'/'+max+')'));
  for(const v of chosen.values()){const b=button(v.name+' ×',()=>{if(!submitted){chosen.delete(v.id);draw()}});b.disabled=submitted;selected.append(b)}
  note.disabled=submitted;groupName.disabled=confirmAudience.disabled=submitted;if(toggle)toggle.disabled=submitted;for(const cb of attach.querySelectorAll('input'))if(submitted)cb.disabled=true;send.disabled=!chosen.size||busy||newGroup&&(!groupName.value.trim()||!confirmAudience.checked)
 }
 search.oninput=draw;groupName.oninput=confirmAudience.onchange=draw;columns.append(list,selected);footer.append(cancel,send);d.append(h,search,groupFields,columns,preview,node('p',copy.scope,'dm-hint'),attach,note,error,footer);
 if(typeof loadDirectory==='function')void (async()=>{try{const caps=await api('GET','/mail/messages/'+message.id+'/share-capabilities');if(!caps.newGroup||!d.open||submitted)return;const catalog=await loadDirectory();if(!d.open||submitted)return;people=(catalog.people??[]).filter(p=>p.id&&p.name);toggle=button(tr('Create new chat','새 채팅방 생성','Tạo cuộc trò chuyện mới'),()=>{if(submitted)return;newGroup=!newGroup;chosen.clear();groupFields.hidden=!newGroup;confirmAudience.checked=false;toggle.textContent=newGroup?tr('Existing chats','기존 채팅방','Cuộc trò chuyện hiện có'):tr('Create new chat','새 채팅방 생성','Tạo cuộc trò chuyện mới');search.value='';draw()});d.insertBefore(toggle,search)}catch{}})();root.append(d);d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();draw();return d
}
// Host mounts this viewer from an existing shared-card click. Always refetch the
// target DTO, do not open the private mailbox or authorize reply from a card.
export async function openSharedMailViewer(root,{api,targetId,locale='en'}){
 const t=labels[locale]??labels.en,d=mailDialog(t.preview),body=node('section',t.loading),close=button(t.close,()=>d.close());d.append(body,close);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
 try{const v=await api('GET','/mail/shares/'+encodeURIComponent(targetId));if(!d.open)return d;body.replaceChildren(node('h3',v.subject),node('p',t.from+': '+v.sender),node('p',stamp(v.receivedAt,locale)),node('p',v.bodyText,'dm-body'));if(v.note)body.append(node('p',v.note,'dm-card-note'));if(v.attachments?.length)body.append(attachmentList(v.attachments,{locale,api,path:'/mail/shares/'+encodeURIComponent(targetId)+'/attachments'}))}catch{if(d.open)body.textContent=t.unavailable}
 return d
}
// A host supplies an actual core message ID, never guesses a card from fallback text.
// The same mounted card is revalidated on core stream changes. Keep an open
// detail only while its exact scoped projection remains unchanged.
const chatCardStates=new WeakMap();
export function clearChatMailCard(root,locale='en'){
 const previous=chatCardStates.get(root);if(previous)previous.cancelled=true;
 chatCardStates.delete(root);
 const hadFocus=root.contains(document.activeElement);
 for(const d of root.querySelectorAll('dialog[open]'))d.close();
 const unavailable=renderMailCard(null,{locale});
 root.replaceChildren(unavailable);
 if(hadFocus){unavailable.tabIndex=-1;unavailable.focus({preventScroll:true})}
}
export async function mountChatMailCard(root,{api,chatMessageId,locale='en',onOpenMail=null,onShare=null,onMore=null,revalidate=false}){
 const t=labels[locale]??labels.en,previous=chatCardStates.get(root);
 if(previous?.pending&&previous.chatMessageId===chatMessageId)return previous.pending;
 if(previous)previous.cancelled=true;
 const state={chatMessageId,fingerprint:revalidate?previous?.fingerprint:null,cancelled:false,pending:null};
 chatCardStates.set(root,state);
 if(!revalidate||!state.fingerprint)root.replaceChildren(node('span',t.loading));
 state.pending=(async()=>{
  try{
   const value=await api('GET','/mail/chat-cards/'+encodeURIComponent(chatMessageId));
   if(value.chatMessageId!==chatMessageId)throw Error('Card mismatch');
   if(state.cancelled||chatCardStates.get(root)!==state||!root.isConnected)return false;
   const fingerprint=JSON.stringify([locale,value]);
   if(state.fingerprint===fingerprint&&root.querySelector('.dm-card'))return true;
   const hadFocus=root.contains(document.activeElement);
   for(const d of root.querySelectorAll('dialog[open]'))d.close();
   root.replaceChildren(renderMailCard(value,{locale,onOpen:v=>{if(v.kind==='mail_share')void openSharedMailViewer(root,{api,targetId:v.targetId,locale});else if(typeof onOpenMail==='function')onOpenMail(v.messageId)},onShare:value.kind==='mail_assistant'&&typeof onShare==='function'?onShare:null,onMore:value.kind==='mail_assistant'&&typeof onMore==='function'?onMore:null}));
   if(hadFocus)root.querySelector('.dm-card-title')?.focus({preventScroll:true});
   state.fingerprint=fingerprint;return true
  }catch{
   if(!state.cancelled&&chatCardStates.get(root)===state&&root.isConnected)clearChatMailCard(root,locale);
   return false
  }finally{state.pending=null}
 })();
 return state.pending
}
export function mountMail(root,{api:requestApi,locale='en',onShare=null,eligibleChatTargets=[],initialMessageId=null,loadProjects=null,onCreateProjectTask=null,onCreateProjectEvent=null,viewOptions={},onOpenSettings=null,onOpenDraftWindow=null,composeOnly=false,initialMailboxId=null,initialDraftId=null,onDraftSaved=null,onDraftClosed=null}){
 const t=labels[locale]??labels.en;
 const w2=(en,ko,vi)=>locale==='ko'?ko:locale==='vi'?vi:en;
 const replyLabels=locale==='ko'?{reply:'회신',reply_all:'전체 회신',forward:'전달',choose:'발신 계정 선택'}:locale==='vi'?{reply:'Trả lời',reply_all:'Trả lời tất cả',forward:'Chuyển tiếp',choose:'Chọn người gửi'}:{reply:'Reply',reply_all:'Reply all',forward:'Forward',choose:'Choose sender'};
 root.replaceChildren();root.classList.add('dice-mail-module');let mailbox=composeOnly?(initialMailboxId??''):'',folder='inbox',query='',selected=null,accounts=[],generation=0,detailGeneration=0,disposed=false,options=normalizeMailViewOptions(viewOptions),activeMail=null,listCursor=null,renderedRows=[];
 let connected=navigator.onLine!==false,connectionEpoch=0;
 async function api(...args){const e=connectionEpoch;if(!connected||disposed)throw Error('Offline');const result=await requestApi(...args);if(!connected||disposed||e!==connectionEpoch)throw Error('Stale connection');return result}
 const applyStyle=()=>{root.dataset.mailLayout=options.layout;root.dataset.mailDensity=options.density};applyStyle();
 const head=node('header',undefined,'dm-header'),heading=node('h2',t.mail),accountSelect=node('select'),search=node('input'),compose=button(t.compose,()=>void openDraft(),'dm-primary');
 accountSelect.setAttribute('aria-label',t.mail);search.type='search';search.placeholder=t.search;search.setAttribute('aria-label',t.search);head.append(heading,accountSelect,search,compose);
 const personalCopy=locale==='ko'?{settings:'개인 메일 설정',label:'라벨',contact:'연락처',signature:'서명',template:'템플릿',filter:'필터',name:'이름',color:'색상',address:'주소',field:'조건 필드',match:'일치 조건',save:'저장',remove:'비활성화',new:'추가',unread:'읽지 않은 메일',starred:'중요 표시',all:'전체',apply:'적용',auto:'자동 공유',target:'채팅방',confirm:'향후 일치하는 메일을 이 채팅방에 공유합니다.'}:locale==='vi'?{settings:'Cài đặt thư cá nhân',label:'Nhãn',contact:'Liên hệ',signature:'Chữ ký',template:'Mẫu',filter:'Bộ lọc',name:'Tên',color:'Màu',address:'Địa chỉ',field:'Trường',match:'Điều kiện',save:'Lưu',remove:'Tắt',new:'Thêm',unread:'Chưa đọc',starred:'Đánh dấu',all:'Tất cả',apply:'Áp dụng',auto:'Chia sẻ tự động',target:'Cuộc trò chuyện',confirm:'Chia sẻ thư phù hợp trong tương lai vào cuộc trò chuyện này.'}:{settings:'Personal mail settings',label:'Labels',contact:'Contacts',signature:'Signatures',template:'Templates',filter:'Filters',name:'Name',color:'Color',address:'Address',field:'Match field',match:'Match value',save:'Save',remove:'Disable',new:'Add',unread:'Unread only',starred:'Starred only',all:'All',apply:'Apply',auto:'Auto-share',target:'Chat',confirm:'Share future matching emails with this chat.'};
 const field=(container,label,input)=>{const l=node('label',undefined,'dm-field');input.setAttribute('aria-label',label);l.append(node('span',label),input);container.append(l);return input};
 function input(container,label,value='',type='text'){const x=node('input');x.type=type;x.value=value;return field(container,label,x)}
 function select(container,label,values){const x=node('select');for(const [k,v] of values){const o=node('option',v);o.value=k;x.append(o)}return field(container,label,x)}
 const projectCopy=locale==='ko'?{projects:'프로젝트 메일',links:'프로젝트 연결',project:'프로젝트',link:'연결',unlink:'연결 해제',reason:'사유',archived:'보관',more:'다음 페이지',current:'현재 원본 열기',version:'원본 버전',task:'프로젝트 업무 생성',event:'프로젝트 일정 생성'}:locale==='vi'?{projects:'Thư dự án',links:'Liên kết dự án',project:'Dự án',link:'Liên kết',unlink:'Bỏ liên kết',reason:'Lý do',archived:'Lưu trữ',more:'Trang tiếp',current:'Mở thư hiện tại',version:'Phiên bản nguồn',task:'Tạo công việc dự án',event:'Tạo sự kiện dự án'}:{projects:'Project mail',links:'Project links',project:'Project',link:'Link',unlink:'Unlink',reason:'Reason',archived:'Archived',more:'Next page',current:'Open current original',version:'Source version',task:'Create project task',event:'Create project event'};
 const projectLabel=p=>p.code+' · '+p.name+(p.archived_at?' ('+projectCopy.archived+')':'');
 const projectPath=m=>'/mail/messages/'+encodeURIComponent(m.id)+'/projects';
 function projectDialog(title){const d=mailDialog(title),panel=node('section'),err=node('p',undefined,'dm-error');err.setAttribute('role','alert');d.append(node('h3',title),panel,err,button(t.close,()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return {d,panel,err}}
 if(typeof loadProjects==='function')head.append(button(projectCopy.projects,()=>void browseProjects()));
 async function openProjectOriginal(id){
  const m=await api('GET','/mail/messages/'+encodeURIComponent(id));if(disposed||!accounts.some(x=>x.id===m.mailboxId))throw Error('Unavailable');
  mailbox=m.mailboxId;accountSelect.value=mailbox;folder=m.folder;labelFilter=null;customFolderId=null;smartBucket=null;selected=null;await refresh();if(!disposed)await openMail(m.id)
 }
 async function browseProjects(){
  const {d,panel,err}=projectDialog(projectCopy.projects);let generation=0;
  try{
   const catalog=await loadProjects();if(!d.open)return;
   const choices=select(panel,projectCopy.project,[['','—'],...catalog.projects.map(p=>[p.id,projectLabel(p)])]),out=node('section');panel.append(out);
   async function load(after=null){
    const g=++generation,p=choices.value;out.replaceChildren();err.textContent='';if(!p)return;out.append(node('p',t.loading));
    try{const q=new URLSearchParams({limit:'20'});if(after)q.set('after',after);const r=await api('GET','/mail/projects/'+p+'/messages?'+q);if(!d.open||g!==generation)return;out.replaceChildren();
     for(const item of r.items){const b=button((item.title||t.empty)+' · '+projectCopy.version+' '+item.source_version,async()=>{try{await openProjectOriginal(item.object_id);if(d.open)d.close()}catch{if(d.open)err.textContent=t.unavailable}});b.title=projectCopy.current;out.append(b)}
     if(!r.items.length)out.append(node('p',t.empty));if(r.next_cursor)out.append(button(projectCopy.more,()=>void load(r.next_cursor)));if(r.limited)out.append(node('p',t.unavailable))
    }catch{if(d.open&&g===generation){out.replaceChildren();err.textContent=t.error}}
   }
   choices.onchange=()=>void load();
  }catch{if(d.open)err.textContent=t.error}
 }
 async function manageProjectLinks(m){
  const {d,panel,err}=projectDialog(projectCopy.links);d.dataset.mailSource=m.id;
  try{
   const [catalog,result]=await Promise.all([loadProjects(),api('GET',projectPath(m))]);if(!d.open)return;
   for(const l of result.links.filter(x=>x.active)){const p=catalog.projects.find(x=>x.id===l.project_id);if(!p)continue;panel.append(node('p',projectLabel(p)+' · '+projectCopy.version+' '+l.source_version));
    const ref={module:'mail',object_id:m.id,revision:l.source_version,project_id:p.id,project_revision:p.revision,relation_revision:l.revision};
    if(!p.archived_at&&typeof onCreateProjectTask==='function')panel.append(button(projectCopy.task,()=>{d.close();onCreateProjectTask(ref)}));
    if(!p.archived_at&&typeof onCreateProjectEvent==='function')panel.append(button(projectCopy.event,()=>{d.close();onCreateProjectEvent(ref)}))
   }
   const active=catalog.projects.filter(p=>!p.archived_at);if(!active.length)return;
   const selected=select(panel,projectCopy.project,active.map(p=>[p.id,projectLabel(p)])),action=select(panel,projectCopy.links,[['link',projectCopy.link],['unlink',projectCopy.unlink]]),reason=input(panel,projectCopy.reason);reason.required=true;reason.maxLength=500;
   const save=button(personalCopy.save,async()=>{if(!reason.value.trim()||save.disabled)return;const old=result.links.find(x=>x.project_id===selected.value);save.disabled=true;try{await api('POST',projectPath(m)+'/'+selected.value,{active:action.value==='link',expected_revision:old?.revision??0,source_version:m.sourceVersion,reason:reason.value.trim()});d.close();void manageProjectLinks(m)}catch{err.textContent=t.invalid;save.disabled=false}});panel.append(save);
  }catch{if(d.open)err.textContent=t.error}
 }
 const ppath=(kind,id=null)=>'/mail/accounts/'+mailbox+'/personal/'+kind+(id?'/'+id:'');
 const organize=locale==='ko'?{folders:'개인 폴더',folder:'폴더',newFolder:'폴더 추가',parent:'상위 폴더',root:'최상위',position:'순서',unfile:'폴더에서 제거',move:'폴더로 이동',smart:'스마트 받은편지함',enabled:'스마트 받은편지함 사용',priority:'우선순위',other:'기타',classify:'메일 분류',always:'이 발신자에게 항상 적용'}:locale==='vi'?{folders:'Thư mục cá nhân',folder:'Thư mục',newFolder:'Thêm thư mục',parent:'Thư mục cha',root:'Gốc',position:'Thứ tự',unfile:'Bỏ khỏi thư mục',move:'Chuyển vào thư mục',smart:'Hộp thư thông minh',enabled:'Bật hộp thư thông minh',priority:'Ưu tiên',other:'Khác',classify:'Phân loại thư',always:'Luôn áp dụng cho người gửi'}:{folders:'Personal folders',folder:'Folder',newFolder:'New folder',parent:'Parent folder',root:'Root',position:'Position',unfile:'Remove from folder',move:'Move to folder',smart:'Smart Inbox',enabled:'Enable Smart Inbox',priority:'Priority',other:'Other',classify:'Classify mail',always:'Always apply to this sender'};
 let labelFilter=null,customFolderId=null,smartBucket=null,smart='all',smartPref=null;
 let advanced={from:'',subject:'',since:'',before:'',hasAttachments:'any'};
 const advancedCopy={title:w2('Advanced search','상세 검색','Tìm kiếm nâng cao'),sender:w2('Exact sender address','발신자 주소 일치','Địa chỉ người gửi'),subject:w2('Subject contains','제목 포함','Tiêu đề chứa'),since:w2('Received from (UTC)','수신 시작일 (UTC)','Nhận từ (UTC)'),before:w2('Received before (UTC)','수신 종료일 미포함 (UTC)','Nhận trước (UTC)'),attachments:w2('Attachments','첨부파일','Tệp đính kèm'),apply:w2('Apply filters','필터 적용','Áp dụng bộ lọc'),reset:w2('Clear filters','필터 해제','Xóa bộ lọc')};

 const smartSelect=select(head,personalCopy.all,[['all',personalCopy.all],['unread',personalCopy.unread],['starred',personalCopy.starred]]);
 smartSelect.onchange=()=>{smart=smartSelect.value;void refresh()};
 if(onOpenSettings){const gear=button('',onOpenSettings,'dm-settings-button'),label=w2('Settings','설정','Cài đặt');gear.setAttribute('aria-label',label);gear.title=label;gear.append(readerIcon('settings'));head.append(gear)}else{head.append(button(personalCopy.settings,()=>void openPersonal()));head.append(button(organize.folders,()=>void folderSettings()),button(organize.smart,()=>void smartSettings()));}
 function folderOptions(rows,exclude=null){const children=new Map();for(const r of rows){const a=children.get(r.parentId)??[];a.push(r);children.set(r.parentId,a)}const out=[];function visit(parent,depth){for(const r of children.get(parent)??[]){if(r.id===exclude)continue;out.push([r.id,'  '.repeat(depth)+r.name]);visit(r.id,depth+1)}}visit(null,0);return out}
 async function folderSettings(){
  if(!mailbox)return;const mb=mailbox,path='/mail/accounts/'+mb+'/folders',d=mailDialog(organize.folders),panel=node('section',t.loading),err=node('p',undefined,'dm-error');d.append(node('h3',organize.folders),panel,err,button(t.close,()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  async function load(){try{const {folders}=await api('GET',path);if(!d.open)return;panel.replaceChildren();const form=node('section');
   function edit(r=null){form.replaceChildren();const name=input(form,personalCopy.name,r?.name??''),parent=select(form,organize.parent,[['',organize.root],...folderOptions(folders,r?.id)]),position=input(form,organize.position,String(r?.position??0),'number');parent.value=r?.parentId??'';const b=button(personalCopy.save,async()=>{b.disabled=true;try{await api(r?'PATCH':'POST',path+(r?'/'+r.id:''),{active:true,expectedRevision:r?.revision??0,name:name.value,parentId:parent.value||null,position:Number(position.value)});await load();void refresh()}catch{err.textContent=t.invalid;b.disabled=false}});form.append(b)}
   for(const [id,name] of folderOptions(folders)){const r=folders.find(x=>x.id===id),line=node('div',undefined,'dm-compose-actions');line.append(button(name,()=>edit(r)),button(personalCopy.remove,async()=>{try{await api('PATCH',path+'/'+id,{active:false,expectedRevision:r.revision});if(customFolderId===id)customFolderId=null;await load();void refresh()}catch{err.textContent=t.invalid}}));panel.append(line)}
   panel.append(button(organize.newFolder,()=>edit()),form)
  }catch{if(d.open)panel.textContent=t.error}}await load()
 }
 async function moveToFolder(m){
  try{const [catalog,membership]=await Promise.all([api('GET','/mail/accounts/'+m.mailboxId+'/folders'),api('GET','/mail/messages/'+m.id+'/custom-folder')]);if(disposed||m.mailboxId!==mailbox)return;
   const d=mailDialog(organize.move),err=node('p',undefined,'dm-error');d.append(node('h3',organize.move));const selected=select(d,organize.folder,[['',organize.unfile],...folderOptions(catalog.folders)]);selected.value=membership.folderId??'';
   const save=button(personalCopy.save,async()=>{try{await api('POST','/mail/messages/'+m.id+'/custom-folder',{folderId:selected.value||null,expectedRevision:membership.revision});d.close();void refresh()}catch{err.textContent=t.invalid}});
   d.append(err,button(t.close,()=>d.close()),save);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.error}
 }
 async function smartSettings(){
  if(!mailbox)return;const mb=mailbox,path='/mail/accounts/'+mb+'/smart-inbox';try{const current=await api('GET',path);if(disposed||mailbox!==mb)return;
   const d=mailDialog(organize.smart),err=node('p',undefined,'dm-error');d.append(node('h3',organize.smart));const enabled=node('input');enabled.type='checkbox';enabled.checked=current.enabled;field(d,organize.enabled,enabled);
   d.append(err,button(t.close,()=>d.close()),button(personalCopy.save,async()=>{try{await api('PATCH',path,{enabled:enabled.checked,expectedRevision:current.revision});if(!enabled.checked)smartBucket=null;d.close();void refresh()}catch{err.textContent=t.invalid}}));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.error}
 }
 async function classifyMail(m){
  try{const current=await api('GET','/mail/messages/'+m.id+'/smart-classification');if(disposed||m.mailboxId!==mailbox)return;
   const d=mailDialog(organize.classify),err=node('p',undefined,'dm-error');d.append(node('h3',organize.classify));const choice=select(d,organize.classify,[['priority',organize.priority],['other',organize.other]]);choice.value=current.bucket;const always=node('input');always.type='checkbox';field(d,organize.always,always);
   d.append(err,button(t.close,()=>d.close()),button(personalCopy.save,async()=>{try{await api('POST','/mail/messages/'+m.id+'/smart-classification',{bucket:choice.value,always:always.checked,expectedRevision:current.revision});d.close();void refresh()}catch{err.textContent=t.invalid}}));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.error}
 }

 if(!onOpenSettings&&eligibleChatTargets.length)head.append(button(personalCopy.auto,()=>void openAutoShare()));
 async function openAutoShare(){
  if(!mailbox)return;
  const mb=mailbox,d=mailDialog(personalCopy.auto),panel=node('section',t.loading),err=node('p',undefined,'dm-error'),path='/mail/accounts/'+mb+'/auto-share';
  d.append(node('h3',personalCopy.auto),panel,err,button(t.close,()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  async function load(){try{
   const r=await api('GET',path);if(!d.open)return;panel.replaceChildren();
   for(const rule of r.rules.filter(x=>x.enabled)){const row=node('div',undefined,'dm-compose-actions');row.append(node('span',rule.sender+' → '+(eligibleChatTargets.find(x=>x.id===rule.roomId)?.name??t.unavailable)),button(personalCopy.remove,async()=>{try{await api('POST',path+'/'+rule.id+'/disable',{expectedRevision:rule.revision});await load()}catch{err.textContent=t.invalid}}));panel.append(row)}
   const sender=input(panel,t.from,'','email'),target=select(panel,personalCopy.target,eligibleChatTargets.map(x=>[x.id,x.name])),confirm=node('input');confirm.type='checkbox';field(panel,personalCopy.confirm,confirm);
   const add=button(personalCopy.save,async()=>{if(!confirm.checked)return;const chosen=eligibleChatTargets.find(x=>x.id===target.value);if(!chosen)return;add.disabled=true;try{await api('POST',path,{sender:sender.value,roomId:chosen.id,membershipEpoch:chosen.membershipEpoch,confirmFutureShare:true});await load()}catch{err.textContent=t.invalid;add.disabled=false}});add.disabled=true;confirm.onchange=()=>{add.disabled=!confirm.checked};panel.append(add)
  }catch{if(d.open)panel.textContent=t.error}}
  await load()
 }

 async function openPersonal(){
  if(!mailbox)return;
  const mb=mailbox,d=mailDialog(personalCopy.settings),h=node('h3',personalCopy.settings),kind=select(d,personalCopy.settings,['label','contact','signature','template','filter'].map(k=>[k,personalCopy[k]])),panel=node('section'),err=node('p',undefined,'dm-error');err.setAttribute('role','alert');
  d.prepend(h);d.append(panel,err,button(t.close,()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();let seq=0;
  async function edit(entry=null){
   const k=kind.value,v=entry?.value??{},form=node('section');panel.append(form);const name=input(form,personalCopy.name,v.name??'');let value=()=>({name:name.value});
   if(k==='label'){const color=select(form,personalCopy.color,['gray','blue','green','yellow','red','purple'].map(x=>[x,x]));color.value=v.color??'gray';value=()=>({name:name.value,color:color.value})}
   if(k==='contact'){const address=input(form,personalCopy.address,v.address??'','email');value=()=>({name:name.value,address:address.value})}
   if(k==='signature'||k==='template'){const subject=k==='template'?input(form,t.subject,v.subject??''):null,body=field(form,t.body,node('textarea'));body.value=v.bodyText??'';value=()=>({name:name.value,bodyText:body.value,...(subject?{subject:subject.value}:{})})}
   if(k==='filter'){const labels=(await api('GET','/mail/accounts/'+mb+'/personal/label')).entries;if(!d.open||kind.value!==k)return;const label=select(form,personalCopy.label,labels.map(x=>[x.id,x.value.name])),f=select(form,personalCopy.field,[['sender',t.from],['subject',t.subject]]),match=input(form,personalCopy.match,v.match??'');f.value=v.field??'subject';if(v.labelId)label.value=v.labelId;value=()=>({name:name.value,labelId:label.value,field:f.value,match:match.value})}
   const save=button(personalCopy.save,async()=>{save.disabled=true;try{await api(entry?'PATCH':'POST','/mail/accounts/'+mb+'/personal/'+k+(entry?'/'+entry.id:''),{expectedRevision:entry?.revision??0,active:true,value:value()});await load();void refresh()}catch{err.textContent=t.invalid;save.disabled=false}});form.append(save)
  }
  async function load(){const g=++seq,k=kind.value;panel.replaceChildren(node('p',t.loading));try{const r=await api('GET','/mail/accounts/'+mb+'/personal/'+k);if(!d.open||g!==seq)return;panel.replaceChildren();for(const e of r.entries){const row=node('div',undefined,'dm-compose-actions');row.append(button(e.value.name,()=>{panel.querySelectorAll('section').forEach(x=>x.remove());void edit(e)}),button(personalCopy.remove,async()=>{try{await api('PATCH','/mail/accounts/'+mb+'/personal/'+k+'/'+e.id,{active:false,expectedRevision:e.revision});await load();void refresh()}catch{err.textContent=t.invalid}}));panel.append(row)}panel.append(button(personalCopy.new,()=>{panel.querySelectorAll('section').forEach(x=>x.remove());void edit()}))}catch{if(d.open&&g===seq)panel.textContent=t.error}}
  kind.onchange=()=>void load();await load()
 }
 async function assignLabels(m){
  try{const [labels,current]=await Promise.all([api('GET',ppath('label')),api('GET','/mail/messages/'+m.id+'/labels')]);if(disposed||mailbox!==m.mailboxId)return;const d=mailDialog(personalCopy.label),err=node('p',undefined,'dm-error');d.append(node('h3',personalCopy.label));
   for(const e of labels.entries){const present=current.labels.find(x=>x.id===e.id);const b=button((present?.active?'✓ ':'')+e.value.name,async()=>{try{await api('POST','/mail/messages/'+m.id+'/labels/'+e.id,{active:!present?.active,expectedRevision:present?.revision??0});d.close();void refresh()}catch{err.textContent=t.invalid}});d.append(b)}
   d.append(err,button(t.close,()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.error}
 }
 function activeAdvanced(){return Object.entries(advanced).filter(([k,v])=>k==='hasAttachments'?v!=='any':!!v).length}
 const advancedButton=button(onOpenSettings?w2('Filter','필터','Lọc'):advancedCopy.title,()=>{
  const {d,panel,err}=projectDialog(advancedCopy.title);
  const from=input(panel,advancedCopy.sender,advanced.from),subject=input(panel,advancedCopy.subject,advanced.subject),since=input(panel,advancedCopy.since,advanced.since),before=input(panel,advancedCopy.before,advanced.before);from.type='email';subject.maxLength=200;since.type=before.type='date';
  const att=select(panel,advancedCopy.attachments,[['any',personalCopy.all],['yes',w2('Has attachment','첨부 있음','Có tệp')],['no',w2('No attachment','첨부 없음','Không có tệp')]]);att.value=advanced.hasAttachments;
  panel.append(node('p',w2('Search within the current mailbox and folder. Dates use UTC; drafts are excluded.','현재 메일함·폴더 내에서 검색합니다. 날짜는 UTC 기준이며 초안은 제외합니다.','Tìm trong hộp thư và thư mục hiện tại. Ngày theo UTC; không gồm bản nháp.')));
  panel.append(button(advancedCopy.reset,()=>{advanced={from:'',subject:'',since:'',before:'',hasAttachments:'any'};updateAdvanced();d.close();void refresh()}),button(advancedCopy.apply,()=>{
   if(!from.checkValidity()||subject.value.length>200||since.value&&before.value&&since.value>=before.value){err.textContent=t.invalid;return}
   advanced={from:from.value.trim(),subject:subject.value,since:since.value,before:before.value,hasAttachments:att.value};updateAdvanced();d.close();void refresh()
  }))
 });
 function updateAdvanced(){const count=activeAdvanced(),label=(onOpenSettings?w2('Filter','필터','Lọc'):advancedCopy.title)+(count?' ('+count+')':'');advancedButton.textContent=label;advancedButton.setAttribute('aria-label',label);advancedButton.title=label;advancedButton.setAttribute('aria-pressed',String(count>0));advancedButton.disabled=folder==='drafts'||!mailbox}
 const grid=node('div',undefined,'dm-layout'),nav=node('nav',undefined,'dm-folders'),list=node('section',undefined,'dm-list'),reader=node('section',t.choose,'dm-reader'),status=node('div',undefined,'dm-status');
 updateAdvanced();compose.disabled=!mailbox;
 list.tabIndex=-1;reader.tabIndex=-1;
 status.setAttribute('role','status');const navButtons={};for(const f of ['inbox','sent','drafts','archive','trash','spam','all']){const b=button(t[f],()=>{folder=f;root.dataset.mailReader='false';labelFilter=null;customFolderId=null;smartBucket=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()});navButtons[f]=b;nav.append(b)}
 if(onOpenSettings){nav.prepend(accountSelect,compose);nav.classList.add('dm-native-folders');head.classList.add('dm-native-header');reader.classList.add('dm-native-reader');const listHeading=node('div',undefined,'dm-list-heading');listHeading.append(search,smartSelect.closest('label')??smartSelect,advancedButton);grid.append(nav,listHeading,list,reader);root.classList.add('dm-native-shell');if(document.documentElement.dataset.diceMobile==='true'){root.append(head,status,grid)}else{nav.prepend(head,status);root.append(grid)}}else{head.append(advancedButton);grid.append(nav,list,reader);root.append(head,status,grid)}
 if(onOpenDraftWindow&&!composeOnly){
  const pop=button(w2('Compose in new window','새 창에서 작성','Soạn trong cửa sổ mới'),()=>{if(!mailbox||!onOpenDraftWindow(mailbox,null))status.textContent=w2('Allow pop-ups to open the composer.','작성창 팝업을 허용하세요.','Cho phép cửa sổ bật lên.')},'dm-compose-popout');
  nav.insertBefore(pop,compose.nextSibling)
 }if(composeOnly)root.classList.add('dm-compose-only');
 accountSelect.onchange=()=>{root.dataset.mailReader='false';advanced={from:'',subject:'',since:'',before:'',hasAttachments:'any'};mailbox=accountSelect.value;labelFilter=null;customFolderId=null;smartBucket=null;smartPref=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()};search.oninput=()=>{query=search.value;void refresh()};
 // Clear native data on a failed current authorization, including sensitive
 // module-owned dialogs. Do not depend on an old list entry for authority.
 function invalidateReader({keepPane=false}={}){
  activeMail=null;selected=null;detailGeneration++;reader.textContent=t.unavailable;
  if(!keepPane)root.dataset.mailReader='false';
  for(const d of root.querySelectorAll('dialog[open]'))d.close()
 }
 const denied=e=>[401,403,404].includes(e?.status);
 function showReadError(target,e,retryRead){
  target.replaceChildren(node('span',denied(e)?t.unavailable:t.error));
  if(denied(e)||!connected||disposed)return;
  const retry=button(w2('Retry','다시 시도','Thử lại'),async()=>{
   if(target===reader&&document.activeElement===retry)reader.focus({preventScroll:true});
   retry.disabled=true;try{await retryRead()}finally{if(retry.isConnected)retry.disabled=false}
  },'dm-read-retry');
  target.append(retry)
 }
 function mailQuery(){const q=new URLSearchParams({folder,query,unread:String(smart==='unread'),starred:String(smart==='starred'),order:options.order,limit:'100'});if(labelFilter)q.set('labelId',labelFilter);if(customFolderId)q.set('customFolderId',customFolderId);if(smartBucket)q.set('smartBucket',smartBucket);for(const [k,v] of Object.entries(advanced))if(v)q.set(k,(k==='since'||k==='before')?v+'T00:00:00Z':v);return q}
 const listCopy=locale==='ko'?{more:'다음 메일',group:'대화',partial:'현재 조회된 메일만 묶어 표시합니다.',thread:'대화 보기',newest:'최신순',oldest:'오래된 순'}:locale==='vi'?{more:'Tải thêm',group:'Hội thoại',partial:'Chỉ nhóm thư đã tải.',thread:'Xem hội thoại',newest:'Mới nhất',oldest:'Cũ nhất'}:{more:'Load more',group:'Conversation',partial:'Groups include loaded messages only.',thread:'View conversation',newest:'Newest first',oldest:'Oldest first'};
 let listFocusId=null;
 const rowById=id=>[...list.querySelectorAll('.dm-row')].find(row=>row.dataset.messageId===id);
 function clearRows(){
  // Keep focus in the list while its authorized rows are being refetched.
  const focused=document.activeElement;
  if(list.contains(focused)&&focused.matches('.dm-row')){
   listFocusId=focused.dataset.messageId;
   list.focus({preventScroll:true});
  }
  list.replaceChildren();
 }
 function drawRows(){
  clearRows();
  const row=m=>{const draft=folder==='drafts',b=button('',()=>draft?void openDraft(m.id):void openMail(m.id),'dm-row');b.dataset.messageId=m.id;b.setAttribute('aria-current',String(selected===m.id));if(!draft&&!m.isRead)b.classList.add('dm-unread');const line=node('div',undefined,'dm-row-line');line.append(node('span',draft?t.drafts:m.sender),node('time',stamp(m.receivedAt,locale)));b.append(line,node('strong',draft?m.envelope.subject:m.subject),node('span',draft?m.bodyText:m.preview,'dm-row-preview'));return b};
  if(options.threadMode==='group'&&folder!=='drafts'){
   list.append(node('p',listCopy.partial,'dm-thread-hint'));
   const groups=new Map();for(const m of renderedRows){const k=m.threadId??m.id;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(m)}
   for(const group of groups.values()){if(group.length===1){list.append(row(group[0]));continue}const section=node('section',undefined,'dm-thread-group');section.append(node('h4',listCopy.group+' · '+group.length));for(const m of group)section.append(row(m));list.append(section)}
  }else for(const m of renderedRows)list.append(row(m));
  if(listCursor&&folder!=='drafts'){const more=button(listCopy.more,async()=>{const seq=generation,current=listCursor;more.disabled=true;try{const q=mailQuery();q.set('after',current);const r=await api('GET','/mail/accounts/'+mailbox+'/messages?'+q);if(disposed||seq!==generation||current!==listCursor)return;const seen=new Set(renderedRows.map(m=>m.id));renderedRows.push(...r.messages.filter(m=>!seen.has(m.id)));listCursor=r.nextCursor??null;drawRows()}catch{if(seq===generation){more.disabled=false;status.textContent=t.error}}},'dm-load-more');list.append(more)}
  if(listFocusId&&document.activeElement===list)rowById(listFocusId)?.focus();
  listFocusId=null;
 }
 list.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown'].includes(e.key)||!e.target.closest('.dm-row'))return;const rows=[...list.querySelectorAll('.dm-row')],i=rows.indexOf(e.target.closest('.dm-row')),next=rows[i+(e.key==='ArrowDown'?1:-1)];if(next){e.preventDefault();next.focus()}});
 async function revalidateReader(){
  if(!selected||!activeMail)return;
  const id=selected,seq=detailGeneration;
  try{const m=await api('GET','/mail/messages/'+id);if(disposed||seq!==detailGeneration||selected!==id)return;
   if(m.mailboxId!==mailbox||m.sourceVersion!==activeMail.sourceVersion){invalidateReader();return}
   if(JSON.stringify(m)!==JSON.stringify(activeMail)){for(const d of root.querySelectorAll('dialog[open][data-mail-source]'))d.close();drawMail(m)}
  }catch{if(!disposed&&seq===detailGeneration&&selected===id)invalidateReader()}
 }
 function setConnectivity(online){const next=online===true;if(next===connected)return;connected=next;connectionEpoch++;generation++;detailGeneration++;
  if(!connected){invalidateReader();accounts=[];renderedRows=[];listCursor=null;listFocusId=null;smartPref=null;accountSelect.replaceChildren();compose.disabled=true;list.replaceChildren();search.value='';query='';advanced={from:'',subject:'',since:'',before:'',hasAttachments:'any'};labelFilter=null;customFolderId=null;smartBucket=null;for(const b of nav.querySelectorAll('.dm-personal-label,.dm-custom-folder,.dm-smart-bucket'))b.remove();status.textContent=w2('Offline - mail hidden until reauthorized','연결 끊김 - 재인증 전까지 메일 숨김','Ngoại tuyến - ẩn thư cho đến khi xác thực lại')}
  else void refresh()
 }
 const wentOffline=()=>setConnectivity(false),wentOnline=()=>setConnectivity(true);
 window.addEventListener('offline',wentOffline);window.addEventListener('online',wentOnline);
 async function refresh(){if(!connected||disposed)return;const seq=++generation;status.textContent=t.loading;try{
  const result=await api('GET','/mail/accounts');if(disposed||seq!==generation)return;accounts=result.mailboxes;if(!accounts.some(a=>a.id===mailbox)){if(mailbox)invalidateReader();mailbox=accounts[0]?.id??'';activeMail=null;selected=null;detailGeneration++;reader.textContent=mailbox?t.choose:t.noAccount}
  accountSelect.replaceChildren();for(const m of accounts){const o=node('option',m.address);o.value=m.id;accountSelect.append(o)}accountSelect.value=mailbox;compose.disabled=!mailbox;updateAdvanced();for(const [f,b] of Object.entries(navButtons))b.setAttribute('aria-pressed',String(folder===f));clearRows();
  if(!mailbox){renderedRows=[];listCursor=null;listFocusId=null;for(const b of nav.querySelectorAll('.dm-personal-label,.dm-custom-folder,.dm-smart-bucket'))b.remove();status.textContent=t.noAccount;return}
  for(const b of nav.querySelectorAll('.dm-personal-label'))b.remove();
  try{const catalog=await api('GET',ppath('label'));if(disposed||seq!==generation)return;for(const entry of catalog.entries){const b=button(entry.value.name,()=>{folder='all';labelFilter=entry.id;customFolderId=null;smartBucket=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()},'dm-personal-label');nav.append(b)}}catch{/* optional pre-migration host */}

  for(const b of nav.querySelectorAll('.dm-custom-folder,.dm-smart-bucket'))b.remove();
  try{const catalog=await api('GET','/mail/accounts/'+mailbox+'/folders');if(disposed||seq!==generation)return;for(const [id,name] of folderOptions(catalog.folders)){nav.append(button(name,()=>{folder='all';customFolderId=id;labelFilter=null;smartBucket=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()},'dm-custom-folder'))}}catch{}
  try{smartPref=await api('GET','/mail/accounts/'+mailbox+'/smart-inbox');if(disposed||seq!==generation)return;if(smartPref.enabled)for(const bucket of ['priority','other'])nav.append(button(organize[bucket]+' ('+smartPref[bucket+'Unread']+')',()=>{folder='inbox';smartBucket=bucket;labelFilter=null;customFolderId=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()},'dm-smart-bucket'));else smartBucket=null}catch{smartPref=null}
  let rows,cursor=null;if(folder==='drafts'){rows=(await api('GET','/mail/accounts/'+mailbox+'/drafts')).drafts.filter(d=>!query||d.envelope.subject.toLowerCase().includes(query.toLowerCase()))}
  else{const r=await api('GET','/mail/accounts/'+mailbox+'/messages?'+mailQuery());rows=r.messages;cursor=r.nextCursor??null}
  if(disposed||seq!==generation)return;status.textContent=rows.length?'':t.empty;renderedRows=rows;listCursor=cursor;drawRows();await revalidateReader();if(disposed||seq!==generation)return;
  for(const d of root.querySelectorAll('dialog[open][data-draft-mailbox]')){
   try{
    const {senders}=await api('GET','/mail/accounts/'+d.dataset.draftMailbox+'/senders');
    if(disposed||seq!==generation)return;
    if(!senders.length||!senders.some(x=>x.id===d.querySelector('select[data-draft-sender]')?.value)){d.close();continue}
    if(d.dataset.draftId){const current=await api('GET','/mail/drafts/'+d.dataset.draftId);if(disposed||seq!==generation)return;if(String(current.revision)!==d.dataset.draftRevision)d.close()}
   }catch{if(!disposed&&seq===generation&&d.open)d.close()}
  }
 }catch(e){if(seq===generation&&!disposed){
  renderedRows=[];listCursor=null;listFocusId=null;list.replaceChildren();if(mailbox)invalidateReader();
  compose.disabled=true;advancedButton.disabled=true;
  if(denied(e)){accounts=[];mailbox='';accountSelect.replaceChildren();for(const b of nav.querySelectorAll('.dm-personal-label,.dm-custom-folder,.dm-smart-bucket'))b.remove()}
  showReadError(status,e,refresh)
 }}}
 function backToList(id){
  return button(w2('Back to list','목록으로','Quay lại danh sách'),()=>{
   root.dataset.mailReader='false';
   (rowById(id)??search).focus();
  },'dm-reader-back')
 }
 function drawMail(m){
  activeMail=m;reader.replaceChildren();const actions=node('div',undefined,'dm-reader-actions');
  actions.setAttribute('role','group');actions.setAttribute('aria-label',w2('Mail actions','메일 작업','Thao tác thư'));actions.append(iconAction(m.isRead?'unread':'read',m.isRead?t.unread:t.read,()=>void change(m,{read:!m.isRead})),iconAction('star',m.isStarred?t.unstar:t.star,()=>void change(m,{starred:!m.isStarred}),{pressed:m.isStarred}));
  const moveActions=node('details',undefined,'dm-reader-more'),summary=node('summary',undefined,'dm-reader-icon'),moveLabel=w2('Move mail','메일 이동','Chuyển thư'),moveMenu=node('div',undefined,'dm-reader-menu');
  summary.title=moveLabel;summary.setAttribute('aria-label',moveLabel);summary.append(readerIcon('move'));moveActions.append(summary,moveMenu);
  moveActions.addEventListener('keydown',e=>{if(e.key==='Escape'&&moveActions.open){e.preventDefault();e.stopPropagation();moveActions.open=false;summary.focus()}});
  moveActions.addEventListener('focusout',e=>{if(e.relatedTarget&&!moveActions.contains(e.relatedTarget))moveActions.open=false});
  for(const dest of (['trash','spam','archive'].includes(m.folder)?['inbox',...['archive','trash','spam'].filter(x=>x!==m.folder)]:['archive','trash','spam'])){
   moveMenu.append(button(t[dest],()=>{moveActions.open=false;if(['trash','spam'].includes(dest)){const {d,panel,err}=projectDialog(w2('Confirm mail move','메일 이동 확인','Xác nhận chuyển thư'));d.dataset.mailSource=m.id;panel.append(node('p',m.subject),node('p',t[dest]));const confirm=button(w2('Confirm move','이동 확인','Xác nhận'),async()=>{confirm.disabled=true;try{await moveFolder(m,dest);d.close()}catch{err.textContent=t.invalid;confirm.disabled=false}});panel.append(confirm)}else void moveFolder(m,dest).catch(()=>{status.textContent=t.invalid})}))
  }actions.append(moveActions);

  if(m.threadId)actions.append(iconAction('thread',listCopy.thread,()=>void openThread(m)));if(onShare)actions.append(iconAction('share',t.share,()=>onShare(m)));if(typeof loadProjects==='function')actions.append(iconAction('link',projectCopy.links,()=>void manageProjectLinks(m)));
  actions.append(iconAction('label',personalCopy.label,()=>void assignLabels(m)));if(!['trash','spam'].includes(m.folder))actions.append(iconAction('folder',organize.move,()=>void moveToFolder(m)));if(smartPref?.enabled&&m.folder==='inbox')actions.append(iconAction('classify',organize.classify,()=>void classifyMail(m)));
  const replies=node('div',undefined,'dm-reader-replies');for(const kind of ['reply','reply_all','forward'])replies.append(iconAction(kind,replyLabels[kind],()=>void beginReply(m,kind)));actions.append(replies);
  const h=node('h2',m.subject),metadata=node('div',undefined,'dm-mail-meta');metadata.append(node('div',t.from+': '+m.sender),node('time',stamp(m.receivedAt,locale)));
  for(const kind of ['to','cc','bcc']){const vals=m.recipients.filter(x=>x.kind===kind).map(x=>x.address);if(vals.length)metadata.append(node('div',t[kind]+': '+vals.join(', ')))}
  if(onOpenSettings){
   const back=backToList(m.id);
   if(options.layout==='list'||document.documentElement.dataset.diceMobile==='true')reader.append(back,h,metadata,actions);
   else{
    const header=node('header',undefined,'dm-reader-header'),envelope=node('div',undefined,'dm-reader-envelope');
    envelope.append(h,metadata);header.append(actions,envelope);reader.append(back,header)
   }
  }else reader.append(actions,h,metadata);
  const body=node('p',m.bodyText,'dm-body'),attachments=m.attachments?.length?attachmentList(m.attachments,{locale,api,path:'/mail/messages/'+m.id+'/attachments'}):null;
  if(attachments&&options.attachmentPlacement==='above')reader.append(attachments);reader.append(body);if(attachments&&options.attachmentPlacement==='below')reader.append(attachments);

 }
 async function openThread(m){
  const seq=detailGeneration,{d,panel,err}=projectDialog(listCopy.thread);d.dataset.mailSource=m.id;panel.append(node('p',t.loading));
  try{const r=await api('GET','/mail/threads/'+encodeURIComponent(m.threadId));if(!d.open||disposed||seq!==detailGeneration){d.close();return}
   panel.replaceChildren();for(const x of r.messages)panel.append(button(x.subject+' · '+stamp(x.receivedAt,locale),()=>{d.close();void openMail(x.id)}));
   if(r.more)panel.append(node('p',listCopy.partial))
  }catch{if(d.open){panel.replaceChildren();err.textContent=t.unavailable}}
 }
 async function openMail(id,{markRead=true}={}){
  const focusInList=list.contains(document.activeElement);
  if(onOpenSettings)root.dataset.mailReader='true';
  if(focusInList&&!list.getClientRects().length)reader.focus({preventScroll:true});
  const seq=++detailGeneration;selected=id;activeMail=null;for(const b of list.querySelectorAll('.dm-row'))b.setAttribute('aria-current',String(b.dataset.messageId===id));reader.textContent=t.loading;try{
  let m=await api('GET','/mail/messages/'+id);if(disposed||seq!==detailGeneration)return;
  if(markRead&&!m.isRead){
   try{
    const updated=await api('PATCH','/mail/messages/'+id+'/state',{expectedRevision:m.revision,read:true});
    m={...m,...updated};
   }catch(error){
    if(error.status!==409)throw error;
    if(disposed||seq!==detailGeneration)return;
    // Another reader or an explicit unread action won the revision race.
    m=await api('GET','/mail/messages/'+id);
   }
  }
  if(disposed||seq!==detailGeneration)return;drawMail(m);void refresh()
 }catch(e){if(!disposed&&seq===detailGeneration){
  const keepPane=onOpenSettings&&!denied(e);
  invalidateReader({keepPane});
  showReadError(reader,e,()=>openMail(id,{markRead:false}));
  if(keepPane)reader.prepend(backToList(id))
 }}}
 async function moveFolder(m,dest){
  await api('PATCH','/mail/messages/'+m.id+'/state',{expectedRevision:m.revision,folder:dest});if(disposed)return;
  if(selected===m.id){activeMail=null;selected=null;detailGeneration++;reader.textContent=t.choose;root.dataset.mailReader='false'}
  await refresh()
 }
 async function change(m,patch){
  if(selected!==m.id)return;
  const seq=detailGeneration;
  try{
   await api('PATCH','/mail/messages/'+m.id+'/state',{expectedRevision:m.revision,...patch});
   if(disposed)return;
   if(seq===detailGeneration)await openMail(m.id,{markRead:false});
   else if(m.mailboxId===mailbox)void refresh();
  }catch(error){
   if(disposed||seq!==detailGeneration)return;
   if(error.status===409){await openMail(m.id,{markRead:false});return}
   if([403,404].includes(error.status)){invalidateReader();void refresh();return}
   status.textContent=t.error;
  }
 }
 async function beginReply(m,kind){
  try{
   const chosen=mailbox,senders=(await api('GET','/mail/accounts/'+m.mailboxId+'/senders')).senders;
   if(disposed||chosen!==mailbox)return;
   if(!senders.length){status.textContent=t.invalid;return}
   const d=mailDialog(replyLabels[kind]),h=node('h3',replyLabels[kind]),field=node('label',replyLabels.choose),sel=node('select'),err=node('p',undefined,'dm-error');err.setAttribute('role','alert');
   for(const x of senders){const o=node('option',x.address);o.value=x.id;sel.append(o)}field.append(sel);
   let submitted=false,op=crypto.randomUUID(),payload;
   const create=button(t.compose,async()=>{if(!submitted){payload={kind,sourceVersion:m.sourceVersion,senderIdentityId:sel.value};submitted=true;sel.disabled=true}create.disabled=true;cancel.disabled=true;try{const draft=await api('POST','/mail/messages/'+m.id+'/reply-drafts',payload,{idempotencyKey:op});d.close();await openDraft(draft.id)}catch{create.disabled=false;cancel.disabled=false;err.textContent=t.invalid}},'dm-primary'),cancel=button(t.cancel,()=>d.close());
   d.append(h,field,err,cancel,create);root.append(d);d.addEventListener('cancel',e=>{if(cancel.disabled)e.preventDefault()});d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.invalid}
 }
 let openingDraft=false;
 async function openDraft(id){
  const phone=document.documentElement.dataset.diceMobile==='true';
  if(openingDraft||root.querySelector('dialog[open][data-draft-mailbox]'))return;
  openingDraft=true;
  try{
   const chosen=mailbox,senders=(await api('GET','/mail/accounts/'+chosen+'/senders')).senders;
   let current=id?await api('GET','/mail/drafts/'+id):null;const cap=await api('GET','/mail/accounts/'+chosen+'/draft-content-capabilities').catch(()=>({contentReady:false,uploadAvailable:false,internalDeliveryAvailable:false}));if(disposed||!connected||mailbox!==chosen)return;
   if(!senders.length||composeOnly&&chosen!==initialMailboxId||current&&current.mailboxId!==chosen){status.textContent=t.invalid;return}
   const editable=!current||current.state==='editing',dialog=node('dialog',undefined,'dm-compose'),form=node('form'),h=node('h3',t.compose),sender=node('select'),error=node('p',undefined,'dm-error');error.setAttribute('role','alert');
   dialog.dataset.draftMailbox=chosen;if(current){dialog.dataset.draftId=current.id;dialog.dataset.draftRevision=String(current.revision)}sender.dataset.draftSender='true';
   for(const v of senders){const o=node('option',v.address);o.value=v.id;sender.append(o)}if(current)sender.value=current.senderIdentityId;sender.disabled=!editable||!!current&&!current.reviewReady;
   const field=(label,input)=>{const l=node('label',undefined,'dm-field');l.append(node('span',label),input);input.setAttribute('aria-label',label);form.append(l)};
   const input=(type,value='')=>{const x=node('input');x.type=type;x.value=value;return x};
   const heading=node('header',undefined,'dm-compose-windowbar'),expandLabel=w2('Expand editor','작성창 확대','Mở rộng cửa sổ soạn'),restoreLabel=w2('Restore editor','작성창 원래 크기','Khôi phục cửa sổ soạn');
   heading.append(h);if(onOpenSettings){const expand=button(expandLabel,()=>{const enlarged=dialog.dataset.expanded==='true';dialog.dataset.expanded=String(!enlarged);expand.textContent=enlarged?expandLabel:restoreLabel;expand.setAttribute('aria-pressed',String(!enlarged))},'dm-compose-expand');expand.setAttribute('aria-pressed','false');heading.append(expand)}
   if(onOpenDraftWindow&&current&&editable){const openSaved=button(w2('Open saved draft in new window','저장된 초안을 새 창에서 열기','Mở bản nháp đã lưu trong cửa sổ mới'),()=>{if(!dialog.open)return;if(!confirm(w2('Open the saved revision? Unsaved changes in this editor will not be transferred.','저장된 버전을 열겠습니까? 이 편집기의 미저장 변경은 이동되지 않습니다.','Mở phiên bản đã lưu? Thay đổi chưa lưu sẽ không được chuyển.')))return;if(onOpenDraftWindow(chosen,current.id))dialog.close();else error.textContent=w2('Allow pop-ups to open the composer.','작성창 팝업을 허용하세요.','Cho phép cửa sổ bật lên.')});heading.append(openSaved)}
   form.append(heading);field(t.from,sender);const to=input('text',current?.envelope.to.join(', ')),cc=input('text',current?.envelope.cc.join(', ')),bcc=input('text',current?.envelope.bcc.join(', ')),subject=input('text',current?.envelope.subject);field(t.to,to);field(t.cc,cc);field(t.bcc,bcc);field(t.subject,subject);const body=node('textarea');body.value=current?.bodyText??'';field(t.body,body);h.id='dm-draft-title-'+crypto.randomUUID();dialog.setAttribute('aria-labelledby',h.id);
   subject.maxLength=998;body.maxLength=100000;
   const tools=node('div',undefined,'dm-compose-actions');form.append(tools);
   let ranges=(current?.formatRanges??[]).map(r=>({...r,styles:[...r.styles]})),formattedText=body.value;
   const formatStatus=node('p',undefined,'dm-format-status');formatStatus.setAttribute('role','status');let paintFormat=()=>{};
   function syncFormat(){if(body.value!==formattedText){if(ranges.length)formatStatus.textContent=w2('Formatting cleared after text change.','본문 변경으로 기존 서식이 해제되었습니다.','Đã bỏ định dạng khi đổi nội dung.');ranges=[];formattedText=body.value}paintFormat()}
   body.addEventListener('input',syncFormat);body.addEventListener('select',()=>paintFormat());body.addEventListener('keyup',()=>paintFormat());
   if(editable&&cap.contentReady){
    const bar=node('div',undefined,'dm-format-toolbar');bar.setAttribute('role','group');bar.setAttribute('aria-label',w2('Draft text formatting','초안 텍스트 서식','Định dạng bản nháp'));
    const formatButtons=new Map();paintFormat=()=>{const a=body.selectionStart,b=body.selectionEnd,exact=ranges.find(r=>r.start===a&&r.end===b);for(const [style,control] of formatButtons)control.setAttribute('aria-pressed',String(!!exact?.styles.includes(style)))};
    const add=(style,label)=>{const control=button(label,()=>{syncFormat();const a=body.selectionStart,b=body.selectionEnd;if(b<=a){formatStatus.textContent=w2('Select text first.','본문 구절을 먼저 선택하세요.','Chọn văn bản trước.');return}
     const exact=ranges.find(r=>r.start===a&&r.end===b);
     if(exact){if(exact.styles.includes(style)){exact.styles=exact.styles.filter(s=>s!==style);if(!exact.styles.length)ranges=ranges.filter(r=>r!==exact)}else exact.styles.push(style)}
     else{if(ranges.length>=200||ranges.some(r=>a<r.end&&b>r.start)){formatStatus.textContent=w2('Select a non-overlapping passage or clear formatting first.','겹치지 않는 구절을 선택하거나 기존 서식을 해제하세요.','Chọn đoạn không chồng lấn hoặc bỏ định dạng.');return}ranges.push({start:a,end:b,styles:[style]});ranges.sort((x,y)=>x.start-y.start)}
     formatStatus.textContent=w2('Format applied. Use Preview to review.','서식 적용됨. 미리보기에서 확인하세요.','Đã định dạng. Kiểm tra trong xem trước.');body.focus();body.setSelectionRange(a,b);paintFormat()
    });control.setAttribute('aria-pressed','false');formatButtons.set(style,control);bar.append(control)};
    add('bold',w2('Bold','굵게','Đậm'));add('italic',w2('Italic','기울임','Nghiêng'));add('underline',w2('Underline','밑줄','Gạch chân'));
    bar.append(button(w2('Convert to plain text','일반 텍스트로 변환','Chuyển sang văn bản thuần'),()=>{
     if(!ranges.length)return;
     const {d:confirmDialog,panel,err}=projectDialog(w2('Review formatting removal','서식 제거 확인','Xác nhận bỏ định dạng'));
     panel.append(node('p',w2('Bold, italic and underline formatting will be removed. Text and attachments will be kept. Cancel to keep formatting.','굵게, 기울임, 밑줄 서식이 제거됩니다. 본문과 첨부파일은 유지됩니다. 취소하면 서식을 유지합니다.','Định dạng đậm, nghiêng, gạch chân sẽ bị bỏ. Giữ văn bản và tệp đính kèm. Hủy để giữ định dạng.')));
     panel.append(button(t.cancel,()=>confirmDialog.close()),button(w2('Confirm plain text','일반 텍스트 전환 확정','Xác nhận văn bản thuần'),()=>{ranges=[];formattedText=body.value;paintFormat();formatStatus.textContent=w2('Plain text; no content removed.','본문을 유지하고 서식만 해제했습니다.','Giữ nội dung, bỏ định dạng.');confirmDialog.close()},'dm-primary'))
    }));form.insertBefore(bar,tools);form.insertBefore(formatStatus,tools)
   }
   const keptUploads=new Set((current?.uploads??[]).map(x=>x.id));let newUploads=[],uploadBusy=false;
   if(current?.uploads?.length||editable&&cap.uploadAvailable){
    const files=node('fieldset',undefined,'dm-draft-attachments'),list=node('div');files.append(node('legend',w2('Draft files','초안 첨부파일','Tệp bản nháp')),list);
    const draw=()=>{list.replaceChildren();for(const a of current?.uploads??[]){const l=node('label'),cb=node('input');cb.type='checkbox';cb.checked=keptUploads.has(a.id);cb.disabled=!editable;cb.onchange=()=>cb.checked?keptUploads.add(a.id):keptUploads.delete(a.id);l.append(cb,node('span',a.name+' · '+Math.ceil(a.size/1024)+' KB'));list.append(l)}
     for(const [i,f] of newUploads.entries()){const row=node('div');row.append(node('span',f.name),button(w2('Remove','제외','Xóa'),()=>{newUploads.splice(i,1);draw()}));list.append(row)}};
    if(editable&&cap.uploadAvailable){const chooser=node('input');chooser.type='file';chooser.multiple=true;chooser.setAttribute('aria-label',w2('Add files','파일 추가','Thêm tệp'));
     chooser.onchange=async()=>{if(uploadBusy)return;uploadBusy=true;chooser.disabled=true;try{
      const added=[...chooser.files];if(added.length+newUploads.length+keptUploads.size+selectedFiles.size>10||added.some(f=>f.size<1||f.size>1048576)||added.reduce((n,f)=>n+f.size,0)+newUploads.reduce((n,f)=>n+f.size,0)>2097152)throw Error('Limit');
      const packed=[];for(const f of added){const bytes=new Uint8Array(await f.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));packed.push({name:f.name,mediaType:f.type==='text/plain'?'text/plain':'application/octet-stream',base64:btoa(binary),size:f.size})}if(dialog.open&&!disposed){newUploads.push(...packed);draw()}
     }catch{if(dialog.open)error.textContent=t.invalid}finally{uploadBusy=false;chooser.disabled=false;chooser.value=''}};files.append(chooser)}
    files.append(node('p',w2('Encrypted, scan-gated draft files. No external sending.','암호화 및 검사 승인 후 초안에 저장합니다. 외부 발송은 지원하지 않습니다.','Lưu mã hóa sau khi kiểm tra; chưa gửi ngoài.')));form.append(files);draw()
   }

   if(editable)for(const k of ['contact','template','signature']){const b=button(personalCopy[k],async()=>{try{const r=await api('GET','/mail/accounts/'+chosen+'/personal/'+k);if(!dialog.open)return;for(const old of tools.querySelectorAll('select'))old.remove();const sel=node('select');sel.setAttribute('aria-label',personalCopy[k]);const empty=node('option',personalCopy.apply);empty.value='';sel.append(empty);for(const e of r.entries){const o=node('option',e.value.name);o.value=e.id;sel.append(o)}sel.onchange=()=>{const item=r.entries.find(x=>x.id===sel.value);if(!item)return;if(k==='contact')to.value=[to.value,item.value.address].filter(Boolean).join(', ');if(k==='signature')body.value+='\n'+item.value.bodyText;if(k==='template'){subject.value=item.value.subject;body.value=item.value.bodyText}sel.remove()};tools.append(sel)}catch{error.textContent=t.invalid}});tools.append(b)}
   const selectedFiles=new Set((current?.attachments??[]).map(a=>a.id));
   if(current?.reviewReady&&current.sourceAttachments?.length){
    const files=node('fieldset',undefined,'dm-draft-attachments');files.append(node('legend',w2('Reuse original attachments','원본 첨부파일 재사용','Dùng lại tệp gốc')));
    for(const a of current.sourceAttachments){
     const l=node('label'),cb=node('input');cb.type='checkbox';cb.checked=selectedFiles.has(a.id);cb.disabled=!editable;cb.setAttribute('aria-label',a.name);cb.onchange=()=>cb.checked?selectedFiles.add(a.id):selectedFiles.delete(a.id);l.append(cb,node('span',a.name+' · '+Math.ceil(a.size/1024)+' KB'));files.append(l)
    }files.append(node('p',w2('Draft references only. Attachment sending is not available.','초안에 원본 참조만 저장합니다. 첨부파일 발송은 지원하지 않습니다.','Chỉ lưu tham chiếu trong bản nháp. Chưa hỗ trợ gửi tệp.')));form.append(files)
   }
   const split=s=>s.split(/[,;]/).map(x=>x.trim()).filter(Boolean);
   function payload(){
    const envelope={to:split(to.value),cc:split(cc.value),bcc:split(bcc.value),subject:subject.value},addresses=[...envelope.to,...envelope.cc,...envelope.bcc];
    if(!sender.value||addresses.length>100||new Set(addresses.map(x=>x.toLowerCase())).size!==addresses.length||addresses.some(x=>x.length>254||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)||/[<>;,]/.test(x))||/[\r\n]/.test(envelope.subject))throw Error('Invalid envelope');
    if(uploadBusy)throw Error('Files still loading');syncFormat();
    return {mailboxId:chosen,senderIdentityId:sender.value,envelope,bodyText:body.value,...(cap.contentReady?{formatRanges:ranges,retainUploadIds:[...keptUploads].sort(),newUploads:newUploads.map(({size,...f})=>f)}:{}),...(current?.reviewReady?{attachmentIds:[...selectedFiles].sort()}:{}),...(current?{expectedRevision:current.revision}:{})}
   }
   const preview=node('section',undefined,'dm-draft-preview');preview.hidden=true;preview.setAttribute('aria-label',w2('Draft preview','초안 미리보기','Xem trước bản nháp'));
   const showPreview=button(w2('Preview','미리보기','Xem trước'),()=>{try{const data=payload();error.textContent='';preview.replaceChildren(button(w2('Back to draft','초안으로 돌아가기','Quay lại bản nháp'),()=>{preview.hidden=true;delete form.dataset.draftMode;dialog.scrollTop=0},'dm-preview-back'),node('h4',w2('Draft preview - no send','초안 미리보기 - 발송하지 않음','Xem trước - không gửi')),node('p',t.from+': '+(senders.find(x=>x.id===data.senderIdentityId)?.address??'')));
    for(const k of ['to','cc','bcc'])preview.append(node('p',t[k]+': '+(data.envelope[k].join(', ')||'—')));
    const rendered=node('p',undefined,'dm-body');let last=0;
    for(const r of data.formatRanges??[]){rendered.append(document.createTextNode(data.bodyText.slice(last,r.start)));const span=node('span',data.bodyText.slice(r.start,r.end));for(const style of r.styles)span.classList.add('dm-format-'+style);rendered.append(span);last=r.end}
    rendered.append(document.createTextNode(data.bodyText.slice(last)));preview.append(node('h4',data.envelope.subject||'—'),rendered);
    for(const f of current?.uploads??[])if(keptUploads.has(f.id))preview.append(node('p',f.name));
    for(const f of newUploads)preview.append(node('p',f.name));
    for(const a of current?.sourceAttachments??[])if(selectedFiles.has(a.id))preview.append(node('p',a.name));
    preview.hidden=false;form.dataset.draftMode='preview';dialog.scrollTop=0
   }catch{preview.hidden=true;error.textContent=t.invalid}});tools.append(showPreview);form.append(preview);
   // Prevent a preview from silently representing earlier unsaved field values.
   const hidePreview=()=>{preview.hidden=true;delete form.dataset.draftMode};form.addEventListener('input',hidePreview);form.addEventListener('change',hidePreview);
   if(onOpenSettings)dialog.classList.add('dm-native-compose');const foot=node('div',undefined,'dm-compose-actions dm-draft-foot'),save=node('button',t.save,'dm-primary');save.type='submit';
   // Capture the mobile draft after setup so defaults do not count as edits.
   let initialDraft=null;
   const fingerprint=()=>JSON.stringify({sender:sender.value,to:to.value,cc:cc.value,bcc:bcc.value,subject:subject.value,body:body.value,ranges,kept:[...keptUploads].sort(),files:[...selectedFiles].sort(),uploads:newUploads.map(f=>[f.name,f.size,f.base64])});
   const allowDismiss=()=>!phone||!editable||initialDraft===null||fingerprint()===initialDraft||confirm(w2('Discard unsaved changes?','저장하지 않은 변경사항을 취소할까요?','Bỏ các thay đổi chưa lưu?'));
   const cancel=button(editable?t.cancel:t.close,()=>{if(!uploadBusy&&allowDismiss())dialog.close()});foot.append(cancel);
   if(editable&&current){
    const discard=button(w2('Discard draft','초안 폐기','Bỏ bản nháp'),()=>{
     const {d:confirmation,panel,err}=projectDialog(w2('Confirm discard draft','초안 폐기 확인','Xác nhận bỏ bản nháp'));
     panel.append(node('p',current.envelope.subject||t.drafts),node('p',w2('Discard this saved draft? Its revision history is retained.','저장된 초안을 폐기합니다. 변경 이력은 보존됩니다.','Bỏ bản nháp đã lưu? Lịch sử phiên bản vẫn được giữ.')));
     const op=crypto.randomUUID(),confirm=button(w2('Confirm discard','폐기 확정','Xác nhận bỏ'),async()=>{confirm.disabled=true;try{await api('POST','/mail/drafts/'+current.id+'/discard',{expectedRevision:current.revision,confirm:true},{idempotencyKey:op});confirmation.close();dialog.close();folder='drafts';void refresh()}catch{err.textContent=t.invalid;confirm.disabled=false}});
     panel.append(confirm)
    });foot.append(discard)
   }
   let sendInternal=null;if(editable&&cap.internalDeliveryAvailable===true){sendInternal=button(w2('Send internally','내부 발송','Gửi nội bộ'),async()=>{
    if(sendInternal.disabled)return;sendInternal.disabled=true;save.disabled=true;cancel.disabled=true;error.textContent='';
    try{
     let saved=current;if(!current||fingerprint()!==savedEditorFingerprint){const data=payload(),payloadFingerprint=JSON.stringify(data);if(payloadFingerprint!==lastPayload){lastPayload=payloadFingerprint;lastOperation=crypto.randomUUID()}saved=current?await api('PATCH','/mail/drafts/'+current.id,data,{idempotencyKey:lastOperation}):await api('POST','/mail/drafts',data,{idempotencyKey:lastOperation});current=saved;savedEditorFingerprint=fingerprint();dialog.dataset.draftId=saved.id;dialog.dataset.draftRevision=String(saved.revision)}
     const sendFingerprint=JSON.stringify([saved.id,saved.revision,saved.recipientHash]);if(sendFingerprint!==lastSendPayload){lastSendPayload=sendFingerprint;lastSendOperation=crypto.randomUUID()}
     await api('POST','/mail/drafts/'+saved.id+'/send',{expectedRevision:saved.revision,confirmRecipientHash:saved.recipientHash},{idempotencyKey:lastSendOperation});
     if(disposed||!dialog.open)return;if(composeOnly)onDraftSaved?.();dialog.close();folder='sent';activeMail=null;selected=null;detailGeneration++;reader.textContent=t.draftSaved;void refresh()
    }catch{if(dialog.open){error.textContent=t.invalid;sendInternal.disabled=false;save.disabled=false;cancel.disabled=false}}
   },'dm-primary');foot.append(cancel,save,sendInternal)}else if(editable)foot.append(save);else for(const i of form.querySelectorAll('input,textarea,select'))i.disabled=true;
   form.append(node('p',t.fixture,'dm-hint'),error,foot);dialog.append(form);root.append(dialog);dialog.addEventListener('cancel',ev=>{if(cancel.disabled||uploadBusy||!allowDismiss())ev.preventDefault()});dialog.addEventListener('close',()=>{dialog.remove();if(composeOnly)onDraftClosed?.()},{once:true});initialDraft=fingerprint();dialog.showModal();
   let lastPayload=null,lastOperation=null,lastSendPayload=null,lastSendOperation=null,savedEditorFingerprint=current?fingerprint():null;
   form.onsubmit=async e=>{
    e.preventDefault();if(!editable||save.disabled)return;save.disabled=true;cancel.disabled=true;error.textContent='';
    try{
     const data=payload(),key=JSON.stringify(data);
     if(key!==lastPayload){lastPayload=key;lastOperation=crypto.randomUUID()}
     const result=current?await api('PATCH','/mail/drafts/'+current.id,data,{idempotencyKey:lastOperation}):await api('POST','/mail/drafts',data,{idempotencyKey:lastOperation});
     if(disposed||!dialog.open)return;if(composeOnly)onDraftSaved?.();dialog.close();folder='drafts';activeMail=null;selected=null;detailGeneration++;reader.textContent=t.draftSaved;void refresh()
    }catch{if(dialog.open){error.textContent=t.invalid;save.disabled=false;cancel.disabled=false}}
   }
  }catch{status.textContent=t.error}finally{openingDraft=false}
 }
 void (async()=>{await refresh();if(composeOnly){if(disposed)return;if(mailbox!==initialMailboxId||!accounts.some(a=>a.id===initialMailboxId)){status.textContent=t.unavailable;return}await openDraft(initialDraftId??undefined);return}if(!initialMessageId||disposed)return;try{const v=await api('GET','/mail/messages/'+encodeURIComponent(initialMessageId));if(disposed||!accounts.some(x=>x.id===v.mailboxId))return;mailbox=v.mailboxId;accountSelect.value=mailbox;folder=v.folder;selected=null;await refresh();if(!disposed)await openMail(v.id)}catch{if(!disposed)status.textContent=t.unavailable}})();return {refresh,setConnectivity,applyPreferences(p){options=normalizeMailViewOptions({...options,...p});applyStyle();if(activeMail&&activeMail.id===selected)drawMail(activeMail);void refresh()},revalidate:refresh,dispose(){disposed=true;connectionEpoch++;generation++;detailGeneration++;window.removeEventListener('offline',wentOffline);window.removeEventListener('online',wentOnline);root.replaceChildren();root.classList.remove('dice-mail-module','dm-native-shell','dm-compose-only');delete root.dataset.mailLayout;delete root.dataset.mailDensity;delete root.dataset.mailReader}}
}

export function normalizeMailViewOptions(raw={}){
 return {layout:raw.layout==='list'?'list':'preview',density:raw.density==='compact'?'compact':'comfortable',threadMode:raw.threadMode==='group'?'group':'separate',order:raw.order==='oldest'?'oldest':'newest',attachmentPlacement:raw.attachmentPlacement==='above'?'above':'below'}
}
// Mount inside the common settings panel. Existing per-mailbox server policies
// and the host's per-account browser options are distinct persistence scopes.
export async function mountMailSettings(root,{api,locale='en',initialOptions={},persistOptions,onSaved=()=>{},onRefresh=()=>{},isActive=()=>root.isConnected}={}){
 if(typeof persistOptions!=='function')throw TypeError('Host preference storage required');
 const sl=(en,ko,vi)=>({en,ko,vi}[locale]??en),settingsNode=node,call=api;
 const sb=(label,fn)=>{const b=settingsNode('button',label,'ds-button');b.type='button';b.onclick=fn;return b};
 const saved=()=>sl('Saved','저장됨','Đã lưu'),saveText=()=>sl('Save','저장','Lưu'),errText=()=>sl('Unable to save. Reload settings and try again.','저장할 수 없습니다. 설정을 다시 불러오고 시도하세요.','Không thể lưu. Tải lại cài đặt và thử lại.'),unready=()=>sl('Not available in this web beta','현재 웹 베타에서는 사용할 수 없음','Chưa hỗ trợ trong bản beta web');
 function sr(parent,label,control,hint=''){const row=settingsNode('label',undefined,'ds-row'),l=settingsNode('span',label,'ds-label');if(hint)l.append(settingsNode('small',hint));control.setAttribute('aria-label',label);row.append(l,control);parent.append(row);return control}
 function ss(parent,label,choices,value,hint=''){const x=settingsNode('select');for(const [v,l] of choices){const o=settingsNode('option',l);o.value=String(v);x.append(o)}x.value=String(value);return sr(parent,label,x,hint)}
 function si(parent,label,value='',type='text'){const x=settingsNode('input');x.type=type;if(type==='checkbox')x.checked=!!value;else x.value=value;return sr(parent,label,x)}
 function heading(parent,label){parent.append(settingsNode('h3',label,'ds-heading'))}
 function note(parent,label){parent.append(settingsNode('p',label,'ds-note'))}
 function result(parent){const x=settingsNode('p','','ds-result');x.setAttribute('role','status');parent.append(x);return x}
 function pending(parent,labels){const box=settingsNode('section',undefined,'ds-pending');heading(box,unready());note(box,labels);parent.append(box)}

 const activeSetting=(_seq,p)=>p===root&&isActive(),refreshCurrent=(_module,opts)=>{if(isActive()){if(opts)onSaved(opts);else onRefresh()}};
 async function mailSettings(p,seq){
  p.replaceChildren(settingsNode('h2',sl('Email','이메일','Email')));
  const data=await call('GET','/mail/accounts');if(!activeSetting(seq,p))return;const local=normalizeMailViewOptions(initialOptions);
  heading(p,sl('Email account','이메일 계정','Tài khoản email'));const accounts=data.mailboxes??[];
  const choose=ss(p,sl('Email account','이메일 계정','Tài khoản email'),accounts.length?accounts.map(x=>[x.id,x.address]):[['',sl('No connected email account','연결된 이메일 계정 없음','Chưa kết nối tài khoản email')]],accounts[0]?.id??'');choose.disabled=!accounts.length;
  note(p,sl('External account linking and delivery are disabled until provider approval.','외부 계정 연결 및 메일 발송은 공급자 연동 승인 전까지 비활성화됩니다.','Liên kết tài khoản ngoài và gửi thư chưa được bật cho đến khi nhà cung cấp được phê duyệt.'));
  heading(p,sl('Email layout','이메일 레이아웃','Bố cục email'));
  const layout=ss(p,sl('Email view mode','이메일 보기 모드','Chế độ xem email'),[['preview',sl('Preview mode','미리보기 모드','Chế độ xem trước')],['list',sl('List mode','목록 모드','Chế độ danh sách')]],local.layout);
  const density=ss(p,sl('List density','목록 밀도','Mật độ danh sách'),[['comfortable',sl('Comfortable','기본','Thoải mái')],['compact',sl('Compact','간결하게','Gọn')]],local.density);
  const thread=ss(p,sl('Email display order','메일 표시 방식','Cách hiển thị thư'),[['separate',sl('List emails separately','개별 메일 목록','Danh sách riêng')],['group',sl('Group into conversations (loaded messages)','대화별 묶음 (조회된 메일)','Nhóm hội thoại (thư đã tải)')]],local.threadMode);
  const order=ss(p,sl('Display order','정렬 순서','Thứ tự hiển thị'),[['newest',sl('New emails at the top','최신 메일 위','Thư mới ở trên')],['oldest',sl('New emails at the bottom','최신 메일 아래','Thư mới ở dưới')]],local.order);
  const placement=ss(p,sl('Attachment placement','첨부파일 위치','Vị trí tệp'),[['above',sl('Above text','본문 위','Trên nội dung')],['below',sl('Below text','본문 아래','Dưới nội dung')]],local.attachmentPlacement);
  note(p,sl('Layout preferences apply to this browser for your account.','레이아웃은 이 브라우저의 계정별 설정입니다.','Bố cục được lưu trên trình duyệt theo tài khoản.'));const msg=result(p);p.append(sb(saveText(),()=>{try{const opts={layout:layout.value,density:density.value,threadMode:thread.value,order:order.value,attachmentPlacement:placement.value};persistOptions(opts);refreshCurrent('mail',opts);msg.textContent=saved()}catch{msg.textContent=errText()}}));
  const accountPanel=settingsNode('section');p.append(accountPanel);let request=0;
  async function loadAccount(){const gen=++request,mb=choose.value;accountPanel.replaceChildren();if(!mb){note(accountPanel,sl('Link an approved mailbox before configuring mailbox-specific settings.','메일함별 설정을 사용하려면 승인된 계정 연결이 필요합니다.','Cần kết nối hộp thư được phê duyệt để dùng cài đặt riêng.'));return}const path='/mail/accounts/'+encodeURIComponent(mb);accountPanel.append(settingsNode('p',sl('Loading…','불러오는 중…','Đang tải…'),'ds-note'));
   try{const [pref,smart]=await Promise.all([call('GET',path+'/notification-preferences'),call('GET',path+'/smart-inbox')]);if(!activeSetting(seq,p)||gen!==request)return;accountPanel.replaceChildren();heading(accountPanel,sl('Notification preferences','알림 환경설정','Tùy chọn thông báo'));
    const enabled=si(accountPanel,sl('New email notification','새 이메일 알림','Thông báo email mới'),pref.newMailEnabled,'checkbox'),scope=ss(accountPanel,sl('Notification scope','알림 범위','Phạm vi thông báo'),[['inbox',sl('Inbox emails only','수신함 이메일만','Chỉ hộp thư đến')],['all',sl('All emails','모든 이메일','Tất cả email')]],pref.scope),banner=si(accountPanel,sl('Banners','배너','Biểu ngữ'),pref.banner,'checkbox'),sound=si(accountPanel,sl('Notification sound','알림음','Âm báo'),pref.sound,'checkbox'),preview=si(accountPanel,sl('Show message preview','내용 미리보기','Xem trước nội dung'),pref.showPreview,'checkbox');
    const status=result(accountPanel),save=sb(saveText(),async()=>{save.disabled=true;try{const r=await call('PATCH',path+'/notification-preferences',{expectedRevision:pref.revision,newMailEnabled:enabled.checked,scope:scope.value,banner:banner.checked,sound:sound.checked,showPreview:preview.checked});pref.revision=r.revision;status.textContent=saved()}catch{status.textContent=errText()}finally{save.disabled=false}});accountPanel.append(save);note(accountPanel,sl('Stored notification policy; delivery and OS notification integrations are not enabled yet.','저장된 알림 정책입니다. 실시간 외부 수신 및 OS 알림 연동은 아직 활성화되지 않았습니다.','Chính sách thông báo được lưu; nhận thư ngoài và thông báo hệ điều hành chưa bật.'));
    heading(accountPanel,sl('Smart inbox','스마트 받은편지함','Hộp thư thông minh'));const smartOn=si(accountPanel,sl('Enable Smart Inbox','스마트 받은편지함 사용','Bật hộp thư thông minh'),smart.enabled,'checkbox'),sm=result(accountPanel),smSave=sb(saveText(),async()=>{smSave.disabled=true;try{const r=await call('PATCH',path+'/smart-inbox',{expectedRevision:smart.revision,enabled:smartOn.checked});smart.revision=r.revision;sm.textContent=saved();refreshCurrent('mail')}catch{sm.textContent=errText()}finally{smSave.disabled=false}});accountPanel.append(smSave);
    heading(accountPanel,sl('Email organization','이메일 관리','Quản lý email'));
    const kinds=[['signature',sl('Email signature','이메일 서명','Chữ ký email')],['template',sl('Email templates','이메일 템플릿','Mẫu email')],['filter',sl('Filters','필터','Bộ lọc')],['label',sl('Labels','라벨','Nhãn')],['contact',sl('Contacts','연락처','Liên hệ')]];
    for(const [kind,label] of kinds){const line=settingsNode('div',undefined,'ds-row');line.append(settingsNode('span',label),sb(sl('Manage','관리','Quản lý'),()=>void personalSettings(accountPanel,path,kind,label,seq,p)));accountPanel.append(line)}
    const folders=settingsNode('div',undefined,'ds-row');folders.append(settingsNode('span',sl('Folders','폴더','Thư mục')),sb(sl('Manage','관리','Quản lý'),()=>void folderSettings(accountPanel,path,seq,p)));accountPanel.append(folders);
    const auto=settingsNode('div',undefined,'ds-row');auto.append(settingsNode('span',sl('Auto-share','자동 공유','Chia sẻ tự động')),sb(sl('Manage','관리','Quản lý'),()=>void autoShareSettings(accountPanel,path,seq,p)));accountPanel.append(auto);
    heading(accountPanel,sl('Offline content','오프라인 메일 내용','Nội dung ngoại tuyến'));note(accountPanel,sl('Mail content is not stored in a persistent browser cache. When connection is lost, the mail view is cleared and access is checked again on reconnect.','메일 내용은 브라우저에 영구 캐시하지 않습니다. 연결이 끊기면 내용을 지우고 재연결 시 권한을 다시 확인합니다.','Không lưu nội dung thư trong bộ nhớ đệm lâu dài. Khi mất kết nối, ẩn thư và kiểm tra lại quyền khi kết nối.'));
    try{const caps=await call('GET',path+'/import-capabilities');if(!activeSetting(seq,p)||gen!==request)return;
     if(caps.mboxPlainImport){heading(accountPanel,sl('Plain-text MBOX import (approved fixture)','일반 텍스트 MBOX 가져오기 (승인된 시험)','Nhập MBOX văn bản (thử nghiệm đã duyệt)'));note(accountPanel,sl('Up to 2 MiB and 50 plain messages, Archive only. No outgoing mail or notifications. PST, HTML and multipart are unavailable.','최대 2 MiB, 일반 메일 50개, 보관함만 지원. 발송 및 알림 없음. PST·HTML·멀티파트 미지원.','Tối đa 2 MiB và 50 thư văn bản, chỉ lưu trữ. Không gửi hay thông báo. Chưa hỗ trợ PST, HTML hoặc multipart.'));
      const file=settingsNode('input');file.type='file';file.accept='.mbox,.mbx';sr(accountPanel,sl('MBOX archive','MBOX 파일','Tệp MBOX'),file);
      const confirm=si(accountPanel,sl('I reviewed this archive and destination','파일과 대상 메일함을 확인했습니다','Đã kiểm tra tệp và hộp thư đích'),false,'checkbox'),msg=result(accountPanel);let key=null,payload=null;
      const go=sb(sl('Import into Archive','보관함으로 가져오기','Nhập vào Lưu trữ'),async()=>{if(!confirm.checked||!file.files.length||go.disabled)return;go.disabled=true;try{const selected=file.files[0];if(selected.size>2097152)throw Error('Too large');if(!payload){payload={archive:new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer()),confirm:true};key=crypto.randomUUID()}if(!activeSetting(seq,p)||gen!==request)return;file.disabled=confirm.disabled=true;const r=await call('POST',path+'/import-mbox',payload,{idempotencyKey:key});if(!activeSetting(seq,p)||gen!==request)return;msg.textContent=sl('Imported: ','가져온 메일: ','Đã nhập: ')+r.imported+' / '+sl('Existing: ','기존: ','Đã có: ')+r.existing;file.value='';confirm.checked=false;file.disabled=confirm.disabled=false;payload=null;key=null;onRefresh()}catch{msg.textContent=errText()}finally{go.disabled=false}});accountPanel.append(go)
     }
    }catch{/* older host or disallowed import */}
   }catch{if(activeSetting(seq,p)&&gen===request)accountPanel.textContent=errText()}}
  choose.onchange=()=>void loadAccount();await loadAccount();
  pending(p,sl('Link/unlink provider accounts, PST/multipart import, encrypted offline storage, default text style, external images, auto-reply, automatic Cc/Bcc, undo send, blocked/trusted senders.','외부 계정 연결·해제, 가져오기·캐시, 기본 글꼴, 외부 이미지, 자동 회신, 자동 참조·숨은 참조, 보내기 취소, 차단·신뢰 발신자.','Liên kết/bỏ liên kết, nhập/bộ nhớ đệm, kiểu chữ, hình ảnh ngoài, trả lời tự động, Cc/Bcc, hoàn tác gửi, chặn/tin cậy người gửi.'));
 }
 function managerPanel(parent,label){parent.querySelector('.ds-manager')?.remove();const x=settingsNode('section',undefined,'ds-manager');const h=settingsNode('div',undefined,'ds-manager-head');h.append(settingsNode('h3',label),sb(sl('Close','닫기','Đóng'),()=>x.remove()));x.append(h);parent.append(x);x.scrollIntoView({block:'nearest'});return x}
 async function personalSettings(parent,path,kind,label,seq,p){const out=managerPanel(parent,label),url=path+'/personal/'+kind;const nameLabel=sl('Name','이름','Tên');let entries=[];
  async function load(){try{const r=await call('GET',url);if(!activeSetting(seq,p)||!out.isConnected)return;entries=r.entries??[];out.querySelectorAll('.ds-managed-content').forEach(x=>x.remove());const body=settingsNode('div',undefined,'ds-managed-content');out.append(body);for(const e of entries){const row=settingsNode('div',undefined,'ds-row');row.append(settingsNode('span',e.value.name),sb(sl('Edit','편집','Sửa'),()=>void edit(e,body)),sb(sl('Disable','비활성화','Tắt'),async()=>{try{await call('PATCH',url+'/'+e.id,{active:false,expectedRevision:e.revision});await load();refreshCurrent('mail')}catch{row.append(settingsNode('small',errText()))}}));body.append(row)}body.append(sb(sl('Add','추가','Thêm'),()=>void edit(null,body)))}catch{out.append(settingsNode('p',errText()))}}
  async function edit(e,body){body.querySelector('.ds-edit')?.remove();const form=settingsNode('section',undefined,'ds-edit');body.append(form);const value=e?.value??{},name=si(form,nameLabel,value.name??'');let get=()=>({name:name.value});if(kind==='label'){const color=ss(form,sl('Color','색상','Màu'),['gray','blue','green','yellow','red','purple'].map(x=>[x,x]),value.color??'gray');get=()=>({name:name.value,color:color.value})}if(kind==='contact'){const address=si(form,sl('Email address','이메일 주소','Địa chỉ email'),value.address??'','email');get=()=>({name:name.value,address:address.value})}if(kind==='template'||kind==='signature'){const subject=kind==='template'?si(form,sl('Subject','제목','Chủ đề'),value.subject??''):null,bodyText=sr(form,sl('Body','본문','Nội dung'),settingsNode('textarea'));bodyText.value=value.bodyText??'';get=()=>({name:name.value,bodyText:bodyText.value,...(subject?{subject:subject.value}:{})})}if(kind==='filter'){try{const r=await call('GET',path+'/personal/label');if(!form.isConnected)return;const labels=ss(form,sl('Label','라벨','Nhãn'),r.entries.map(x=>[x.id,x.value.name]),value.labelId??r.entries[0]?.id??''),field=ss(form,sl('Match field','조건 필드','Trường đối sánh'),[['subject',sl('Subject','제목','Chủ đề')],['sender',sl('Sender','발신자','Người gửi')]],value.field??'subject'),match=si(form,sl('Match value','일치 조건','Giá trị'),value.match??'');get=()=>({name:name.value,labelId:labels.value,field:field.value,match:match.value})}catch{note(form,errText());return}}
   const msg=result(form),save=sb(saveText(),async()=>{save.disabled=true;try{await call(e?'PATCH':'POST',url+(e?'/'+e.id:''),{expectedRevision:e?.revision??0,active:true,value:get()});await load();refreshCurrent('mail')}catch{msg.textContent=errText();save.disabled=false}});form.append(save)}await load()}
 async function folderSettings(parent,path,seq,p){const out=managerPanel(parent,sl('Folders','폴더','Thư mục')),url=path+'/folders';async function load(){try{const r=await call('GET',url);if(!activeSetting(seq,p)||!out.isConnected)return;out.querySelector('.ds-managed-content')?.remove();const body=settingsNode('div',undefined,'ds-managed-content');out.append(body);const rows=r.folders??[];const edit=e=>{body.querySelector('.ds-edit')?.remove();const form=settingsNode('section',undefined,'ds-edit');body.append(form);const name=si(form,sl('Name','이름','Tên'),e?.name??''),parentId=ss(form,sl('Parent folder','상위 폴더','Thư mục cha'),[['',sl('Root','최상위','Gốc')],...rows.filter(x=>x.id!==e?.id).map(x=>[x.id,x.name])],e?.parentId??''),position=si(form,sl('Position','순서','Vị trí'),String(e?.position??0),'number'),msg=result(form),save=sb(saveText(),async()=>{save.disabled=true;try{await call(e?'PATCH':'POST',url+(e?'/'+e.id:''),{active:true,expectedRevision:e?.revision??0,name:name.value,parentId:parentId.value||null,position:Number(position.value)});await load();refreshCurrent('mail')}catch{msg.textContent=errText();save.disabled=false}});form.append(save)};for(const e of rows){const row=settingsNode('div',undefined,'ds-row');row.append(settingsNode('span',e.name),sb(sl('Edit','편집','Sửa'),()=>edit(e)),sb(sl('Disable','비활성화','Tắt'),async()=>{try{await call('PATCH',url+'/'+e.id,{active:false,expectedRevision:e.revision});await load();refreshCurrent('mail')}catch{note(row,errText())}}));body.append(row)}body.append(sb(sl('Add folder','폴더 추가','Thêm thư mục'),()=>edit(null)))}catch{note(out,errText())}}await load()}
 async function autoShareSettings(parent,path,seq,p){const out=managerPanel(parent,sl('Auto-share','자동 공유','Chia sẻ tự động')),url=path+'/auto-share';try{const [r,targets]=await Promise.all([call('GET',url),call('GET','/mail/chat-targets')]);if(!activeSetting(seq,p)||!out.isConnected)return;for(const e of r.rules.filter(x=>x.enabled)){const row=settingsNode('div',undefined,'ds-row');row.append(settingsNode('span',e.sender+' → '+(targets.targets.find(x=>x.id===e.roomId)?.name??'—')+(e.reviewRequired?' · '+sl('Review required','재확인 필요','Cần xem lại'):'')),sb(sl('Disable','비활성화','Tắt'),async()=>{try{await call('POST',url+'/'+e.id+'/disable',{expectedRevision:e.revision});void autoShareSettings(parent,path,seq,p)}catch{note(row,errText())}}));out.append(row)}if(!targets.targets.length)return;const sender=si(out,sl('Sender','발신자','Người gửi'),'','email'),target=ss(out,sl('Chat','채팅방','Cuộc trò chuyện'),targets.targets.map(x=>[x.id,x.name]),targets.targets[0].id),confirm=si(out,sl('I agree to share future matching emails with the current chat audience; membership changes require new consent','향후 일치하는 메일을 현재 채팅방 구성원에게 공유하는 데 동의합니다. 구성원 변경 시 다시 확인해야 합니다.','Đồng ý chia sẻ email phù hợp cho thành viên hiện tại; cần xác nhận lại khi thay đổi'),false,'checkbox'),msg=result(out),save=sb(saveText(),async()=>{if(!confirm.checked)return;save.disabled=true;try{const x=targets.targets.find(x=>x.id===target.value);await call('POST',url,{sender:sender.value,roomId:x.id,membershipEpoch:x.membershipEpoch,confirmFutureShare:true});void autoShareSettings(parent,path,seq,p)}catch{msg.textContent=errText();save.disabled=false}});save.disabled=true;confirm.onchange=()=>{save.disabled=!confirm.checked};out.append(save)}catch{note(out,errText())}}

 await mailSettings(root,1);
 return {dispose(){root.replaceChildren()}}
}
