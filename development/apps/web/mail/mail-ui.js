// DICE module mount; the host supplies its existing authenticated API client.
// This preview does not create an account, store credentials or activate a provider.
const labels={
 en:{mail:'Mail',inbox:'Inbox',sent:'Sent',drafts:'Drafts',archive:'Archive',trash:'Trash',spam:'Spam',all:'All mail',search:'Search mail',compose:'Compose',loading:'Loading…',empty:'No messages',choose:'Select a message',noAccount:'No connected mailbox',error:'Unable to load mail',read:'Mark read',unread:'Mark unread',star:'Star',unstar:'Unstar',from:'From',to:'To',cc:'Cc',bcc:'Bcc',subject:'Subject',body:'Message',save:'Save draft',cancel:'Cancel',close:'Close',share:'Share to chat',details:'Open email',assistant:'Mail Assistant',more:'More',unavailable:'Unavailable',preview:'Shared email',draftSaved:'Draft saved',invalid:'Check the draft and mailbox permissions.',fixture:'External delivery is not enabled.'},
 ko:{mail:'이메일',inbox:'받은편지함',sent:'보낸편지함',drafts:'임시보관함',archive:'보관함',trash:'휴지통',spam:'스팸',all:'전체 메일',search:'메일 검색',compose:'작성',loading:'불러오는 중…',empty:'메일 없음',choose:'메일을 선택하세요.',noAccount:'연결된 메일 계정 없음',error:'메일을 불러올 수 없습니다.',read:'읽음으로 표시',unread:'읽지 않음으로 표시',star:'별표',unstar:'별표 해제',from:'보낸 사람',to:'받는 사람',cc:'참조',bcc:'숨은 참조',subject:'제목',body:'본문',save:'임시 저장',cancel:'취소',close:'닫기',share:'채팅에 공유',details:'이메일 열기',assistant:'Mail Assistant',more:'더보기',unavailable:'사용할 수 없음',preview:'공유된 이메일',draftSaved:'임시 저장 완료',invalid:'초안 및 메일함 권한을 확인하세요.',fixture:'외부 메일 발송이 활성화되지 않았습니다.'},
 vi:{mail:'Thư',inbox:'Hộp thư đến',sent:'Đã gửi',drafts:'Bản nháp',archive:'Lưu trữ',trash:'Thùng rác',spam:'Thư rác',all:'Tất cả thư',search:'Tìm kiếm thư',compose:'Soạn thư',loading:'Đang tải…',empty:'Không có thư',choose:'Chọn một thư',noAccount:'Chưa kết nối hộp thư',error:'Không thể tải thư',read:'Đánh dấu đã đọc',unread:'Đánh dấu chưa đọc',star:'Gắn sao',unstar:'Bỏ sao',from:'Từ',to:'Đến',cc:'Cc',bcc:'Bcc',subject:'Chủ đề',body:'Nội dung',save:'Lưu bản nháp',cancel:'Hủy',close:'Đóng',share:'Chia sẻ vào chat',details:'Mở thư',assistant:'Mail Assistant',more:'Thêm',unavailable:'Không khả dụng',preview:'Thư đã chia sẻ',draftSaved:'Đã lưu bản nháp',invalid:'Kiểm tra bản nháp và quyền.',fixture:'Chưa bật gửi thư ra ngoài.'}
};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const button=(s,fn,cls)=>{const b=node('button',s,cls);b.type='button';b.addEventListener('click',fn);return b};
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
 if(onShare||onMore){const actions=node('div',undefined,'dm-card-actions');if(onShare)actions.append(button(t.share,()=>onShare(value)));if(onMore)actions.append(button('…',()=>onMore(value),'dm-card-more'));card.append(actions)}
 return card
}
// Up to ten explicitly selected eligible targets. No inferred recipient mapping.
export function openMailSharePicker(root,{message,api,targets,locale='en',onShared=()=>{}}){
 const t=labels[locale]??labels.en;
 const copy=locale==='ko'?{target:'공유 대상',selected:'선택된 대상',search:'채팅방 검색',scope:'선택한 채팅방에 이메일을 공유합니다.',note:'메시지 남기기',retry:'공유 결과를 확인할 수 없습니다. 동일한 요청을 다시 시도하세요.'}:locale==='vi'?{target:'Người nhận',selected:'Đã chọn',search:'Tìm cuộc trò chuyện',scope:'Chia sẻ thư vào các cuộc trò chuyện đã chọn.',note:'Để lại tin nhắn',retry:'Không xác nhận được kết quả. Thử lại cùng yêu cầu.'}:{target:'Share to',selected:'Selected chats',search:'Search chats',scope:'Share the email with the selected chats.',note:'Leave a message',retry:'Could not confirm the result. Retry the same request.'};
 const d=node('dialog',undefined,'dm-share-picker'),h=node('h3',t.share),search=node('input'),columns=node('div',undefined,'dm-share-columns'),list=node('div',undefined,'dm-share-list'),selected=node('div',undefined,'dm-share-selected'),preview=node('p',message.subject,'dm-share-subject'),footer=node('footer'),error=node('p',undefined,'dm-error'),note=node('textarea');
 error.setAttribute('role','alert');search.type='search';search.placeholder=copy.search;search.setAttribute('aria-label',copy.search);
 note.placeholder=copy.note;note.setAttribute('aria-label',copy.note);note.maxLength=2000;note.rows=2;
 const chosen=new Map(),attachmentIds=new Set(),attach=node('section',undefined,'dm-attachments');
 if(message.attachments?.length){attach.append(node('h4',attachmentLabel(locale)));for(const a of message.attachments){const l=node('label',undefined,'dm-share-option'),cb=node('input');cb.type='checkbox';cb.disabled=!!a.scanState&&a.scanState!=='clean';cb.onchange=()=>{if(cb.checked)attachmentIds.add(a.id);else attachmentIds.delete(a.id)};l.append(cb,node('span',a.name));attach.append(l)}}
 let busy=false,submitted=false,operationId=crypto.randomUUID(),payload=null;
 const send=button(t.share,async()=>{
  if(!chosen.size||busy)return;
  if(!submitted){payload={sourceVersion:message.sourceVersion,targets:[...chosen.values()].map(x=>({roomId:x.id,membershipEpoch:x.membershipEpoch})),note:note.value,attachmentIds:[...attachmentIds],confirmScope:true};submitted=true}
  busy=true;cancel.disabled=true;error.textContent='';draw();
  try{const result=await api('POST','/mail/messages/'+message.id+'/shares',payload,{idempotencyKey:operationId});d.close();onShared(result)}
  catch{busy=false;cancel.disabled=false;error.textContent=copy.retry;draw()}
 },'dm-primary');
 const cancel=button(t.cancel,()=>d.close());
 function draw(){
  list.replaceChildren(node('h4',copy.target));
  for(const v of targets.filter(x=>x.name.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))){
   const l=node('label',undefined,'dm-share-option'),input=node('input');input.type='checkbox';input.checked=chosen.has(v.id);input.disabled=submitted||!input.checked&&chosen.size>=10;
   input.onchange=()=>{if(input.checked&&chosen.size<10)chosen.set(v.id,v);else if(!input.checked)chosen.delete(v.id);draw()};
   l.append(input,node('span',v.name));list.append(l)
  }
  selected.replaceChildren(node('h4',copy.selected+' ('+chosen.size+'/10)'));
  for(const v of chosen.values()){const b=button(v.name+' ×',()=>{if(!submitted){chosen.delete(v.id);draw()}});b.disabled=submitted;selected.append(b)}
  note.disabled=submitted;for(const cb of attach.querySelectorAll('input'))if(submitted)cb.disabled=true;send.disabled=!chosen.size||busy
 }
 search.oninput=draw;columns.append(list,selected);footer.append(cancel,send);d.append(h,search,columns,preview,node('p',copy.scope,'dm-hint'),attach,note,error,footer);root.append(d);d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();draw();return d
}
// Host mounts this viewer from an existing shared-card click. Always refetch the
// target DTO, do not open the private mailbox or authorize reply from a card.
export async function openSharedMailViewer(root,{api,targetId,locale='en'}){
 const t=labels[locale]??labels.en,d=node('dialog',undefined,'dm-compose'),body=node('section',t.loading),close=button(t.close,()=>d.close());d.append(body,close);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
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
 for(const d of root.querySelectorAll('dialog[open]'))d.close();
 root.replaceChildren(renderMailCard(null,{locale}));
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
   for(const d of root.querySelectorAll('dialog[open]'))d.close();
   root.replaceChildren(renderMailCard(value,{locale,onOpen:v=>{if(v.kind==='mail_share')void openSharedMailViewer(root,{api,targetId:v.targetId,locale});else if(typeof onOpenMail==='function')onOpenMail(v.messageId)},onShare:value.kind==='mail_assistant'&&typeof onShare==='function'?onShare:null,onMore:value.kind==='mail_assistant'&&typeof onMore==='function'?onMore:null}));
   state.fingerprint=fingerprint;return true
  }catch{
   if(!state.cancelled&&chatCardStates.get(root)===state&&root.isConnected)clearChatMailCard(root,locale);
   return false
  }finally{state.pending=null}
 })();
 return state.pending
}
export function mountMail(root,{api,locale='en',onShare=null,eligibleChatTargets=[],initialMessageId=null,loadProjects=null,onCreateProjectTask=null,onCreateProjectEvent=null,viewOptions={},onOpenSettings=null}){
 const t=labels[locale]??labels.en;
 const replyLabels=locale==='ko'?{reply:'회신',reply_all:'전체 회신',forward:'전달',choose:'발신 계정 선택'}:locale==='vi'?{reply:'Trả lời',reply_all:'Trả lời tất cả',forward:'Chuyển tiếp',choose:'Chọn người gửi'}:{reply:'Reply',reply_all:'Reply all',forward:'Forward',choose:'Choose sender'};
 root.replaceChildren();root.classList.add('dice-mail-module');let mailbox='',folder='inbox',query='',selected=null,accounts=[],generation=0,detailGeneration=0,disposed=false,options={layout:'preview',density:'comfortable',...viewOptions};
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
 function projectDialog(title){const d=node('dialog',undefined,'dm-compose'),panel=node('section'),err=node('p',undefined,'dm-error');err.setAttribute('role','alert');d.append(node('h3',title),panel,err,button(t.close,()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return {d,panel,err}}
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
  const {d,panel,err}=projectDialog(projectCopy.links);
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

 const smartSelect=select(head,personalCopy.all,[['all',personalCopy.all],['unread',personalCopy.unread],['starred',personalCopy.starred]]);
 smartSelect.onchange=()=>{smart=smartSelect.value;void refresh()};
 if(onOpenSettings){const gear=button('⚙',onOpenSettings,'dm-settings-button');gear.setAttribute('aria-label',locale==='ko'?'설정':locale==='vi'?'Cài đặt':'Settings');head.append(gear)}else{head.append(button(personalCopy.settings,()=>void openPersonal()));head.append(button(organize.folders,()=>void folderSettings()),button(organize.smart,()=>void smartSettings()));}
 function folderOptions(rows,exclude=null){const children=new Map();for(const r of rows){const a=children.get(r.parentId)??[];a.push(r);children.set(r.parentId,a)}const out=[];function visit(parent,depth){for(const r of children.get(parent)??[]){if(r.id===exclude)continue;out.push([r.id,'  '.repeat(depth)+r.name]);visit(r.id,depth+1)}}visit(null,0);return out}
 async function folderSettings(){
  if(!mailbox)return;const mb=mailbox,path='/mail/accounts/'+mb+'/folders',d=node('dialog',undefined,'dm-compose'),panel=node('section',t.loading),err=node('p',undefined,'dm-error');d.append(node('h3',organize.folders),panel,err,button(t.close,()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  async function load(){try{const {folders}=await api('GET',path);if(!d.open)return;panel.replaceChildren();const form=node('section');
   function edit(r=null){form.replaceChildren();const name=input(form,personalCopy.name,r?.name??''),parent=select(form,organize.parent,[['',organize.root],...folderOptions(folders,r?.id)]),position=input(form,organize.position,String(r?.position??0),'number');parent.value=r?.parentId??'';const b=button(personalCopy.save,async()=>{b.disabled=true;try{await api(r?'PATCH':'POST',path+(r?'/'+r.id:''),{active:true,expectedRevision:r?.revision??0,name:name.value,parentId:parent.value||null,position:Number(position.value)});await load();void refresh()}catch{err.textContent=t.invalid;b.disabled=false}});form.append(b)}
   for(const [id,name] of folderOptions(folders)){const r=folders.find(x=>x.id===id),line=node('div',undefined,'dm-compose-actions');line.append(button(name,()=>edit(r)),button(personalCopy.remove,async()=>{try{await api('PATCH',path+'/'+id,{active:false,expectedRevision:r.revision});if(customFolderId===id)customFolderId=null;await load();void refresh()}catch{err.textContent=t.invalid}}));panel.append(line)}
   panel.append(button(organize.newFolder,()=>edit()),form)
  }catch{if(d.open)panel.textContent=t.error}}await load()
 }
 async function moveToFolder(m){
  try{const [catalog,membership]=await Promise.all([api('GET','/mail/accounts/'+m.mailboxId+'/folders'),api('GET','/mail/messages/'+m.id+'/custom-folder')]);if(disposed||m.mailboxId!==mailbox)return;
   const d=node('dialog',undefined,'dm-compose'),err=node('p',undefined,'dm-error');d.append(node('h3',organize.move));const selected=select(d,organize.folder,[['',organize.unfile],...folderOptions(catalog.folders)]);selected.value=membership.folderId??'';
   const save=button(personalCopy.save,async()=>{try{await api('POST','/mail/messages/'+m.id+'/custom-folder',{folderId:selected.value||null,expectedRevision:membership.revision});d.close();void refresh()}catch{err.textContent=t.invalid}});
   d.append(err,button(t.close,()=>d.close()),save);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.error}
 }
 async function smartSettings(){
  if(!mailbox)return;const mb=mailbox,path='/mail/accounts/'+mb+'/smart-inbox';try{const current=await api('GET',path);if(disposed||mailbox!==mb)return;
   const d=node('dialog',undefined,'dm-compose'),err=node('p',undefined,'dm-error');d.append(node('h3',organize.smart));const enabled=node('input');enabled.type='checkbox';enabled.checked=current.enabled;field(d,organize.enabled,enabled);
   d.append(err,button(t.close,()=>d.close()),button(personalCopy.save,async()=>{try{await api('PATCH',path,{enabled:enabled.checked,expectedRevision:current.revision});if(!enabled.checked)smartBucket=null;d.close();void refresh()}catch{err.textContent=t.invalid}}));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.error}
 }
 async function classifyMail(m){
  try{const current=await api('GET','/mail/messages/'+m.id+'/smart-classification');if(disposed||m.mailboxId!==mailbox)return;
   const d=node('dialog',undefined,'dm-compose'),err=node('p',undefined,'dm-error');d.append(node('h3',organize.classify));const choice=select(d,organize.classify,[['priority',organize.priority],['other',organize.other]]);choice.value=current.bucket;const always=node('input');always.type='checkbox';field(d,organize.always,always);
   d.append(err,button(t.close,()=>d.close()),button(personalCopy.save,async()=>{try{await api('POST','/mail/messages/'+m.id+'/smart-classification',{bucket:choice.value,always:always.checked,expectedRevision:current.revision});d.close();void refresh()}catch{err.textContent=t.invalid}}));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.error}
 }

 if(!onOpenSettings&&eligibleChatTargets.length)head.append(button(personalCopy.auto,()=>void openAutoShare()));
 async function openAutoShare(){
  if(!mailbox)return;
  const mb=mailbox,d=node('dialog',undefined,'dm-compose'),panel=node('section',t.loading),err=node('p',undefined,'dm-error'),path='/mail/accounts/'+mb+'/auto-share';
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
  const mb=mailbox,d=node('dialog',undefined,'dm-compose'),h=node('h3',personalCopy.settings),kind=select(d,personalCopy.settings,['label','contact','signature','template','filter'].map(k=>[k,personalCopy[k]])),panel=node('section'),err=node('p',undefined,'dm-error');err.setAttribute('role','alert');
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
  try{const [labels,current]=await Promise.all([api('GET',ppath('label')),api('GET','/mail/messages/'+m.id+'/labels')]);if(disposed||mailbox!==m.mailboxId)return;const d=node('dialog',undefined,'dm-compose'),err=node('p',undefined,'dm-error');d.append(node('h3',personalCopy.label));
   for(const e of labels.entries){const present=current.labels.find(x=>x.id===e.id);const b=button((present?.active?'✓ ':'')+e.value.name,async()=>{try{await api('POST','/mail/messages/'+m.id+'/labels/'+e.id,{active:!present?.active,expectedRevision:present?.revision??0});d.close();void refresh()}catch{err.textContent=t.invalid}});d.append(b)}
   d.append(err,button(t.close,()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.error}
 }
 const grid=node('div',undefined,'dm-layout'),nav=node('nav',undefined,'dm-folders'),list=node('section',undefined,'dm-list'),reader=node('section',t.choose,'dm-reader'),status=node('div',undefined,'dm-status');
 status.setAttribute('role','status');const navButtons={};for(const f of ['inbox','sent','drafts','archive','trash','spam','all']){const b=button(t[f],()=>{folder=f;root.dataset.mailReader='false';labelFilter=null;customFolderId=null;smartBucket=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()});navButtons[f]=b;nav.append(b)}
 if(onOpenSettings){nav.prepend(accountSelect,compose);nav.classList.add('dm-native-folders');head.classList.add('dm-native-header');reader.classList.add('dm-native-reader');const listHeading=node('div',undefined,'dm-list-heading');listHeading.append(search,smartSelect.closest('label')??smartSelect);grid.append(nav,listHeading,list,reader);root.classList.add('dm-native-shell')}else grid.append(nav,list,reader);root.append(head,status,grid);
 accountSelect.onchange=()=>{root.dataset.mailReader='false';mailbox=accountSelect.value;labelFilter=null;customFolderId=null;smartBucket=null;smartPref=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()};search.oninput=()=>{query=search.value;void refresh()};
 async function refresh(){const seq=++generation;status.textContent=t.loading;try{
  const result=await api('GET','/mail/accounts');if(disposed||seq!==generation)return;accounts=result.mailboxes;if(!accounts.some(a=>a.id===mailbox)){mailbox=accounts[0]?.id??'';selected=null;detailGeneration++;reader.textContent=t.choose}
  accountSelect.replaceChildren();for(const m of accounts){const o=node('option',m.address);o.value=m.id;accountSelect.append(o)}accountSelect.value=mailbox;compose.disabled=!mailbox;for(const [f,b] of Object.entries(navButtons))b.setAttribute('aria-pressed',String(folder===f));list.replaceChildren();
  if(!mailbox){status.textContent=t.noAccount;return}
  for(const b of nav.querySelectorAll('.dm-personal-label'))b.remove();
  try{const catalog=await api('GET',ppath('label'));if(disposed||seq!==generation)return;for(const entry of catalog.entries){const b=button(entry.value.name,()=>{folder='all';labelFilter=entry.id;customFolderId=null;smartBucket=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()},'dm-personal-label');nav.append(b)}}catch{/* optional pre-migration host */}

  for(const b of nav.querySelectorAll('.dm-custom-folder,.dm-smart-bucket'))b.remove();
  try{const catalog=await api('GET','/mail/accounts/'+mailbox+'/folders');if(disposed||seq!==generation)return;for(const [id,name] of folderOptions(catalog.folders)){nav.append(button(name,()=>{folder='all';customFolderId=id;labelFilter=null;smartBucket=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()},'dm-custom-folder'))}}catch{}
  try{smartPref=await api('GET','/mail/accounts/'+mailbox+'/smart-inbox');if(disposed||seq!==generation)return;if(smartPref.enabled)for(const bucket of ['priority','other'])nav.append(button(organize[bucket]+' ('+smartPref[bucket+'Unread']+')',()=>{folder='inbox';smartBucket=bucket;labelFilter=null;customFolderId=null;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()},'dm-smart-bucket'));else smartBucket=null}catch{smartPref=null}
  let rows;if(folder==='drafts'){rows=(await api('GET','/mail/accounts/'+mailbox+'/drafts')).drafts.filter(d=>!query||d.envelope.subject.toLowerCase().includes(query.toLowerCase()))}
  else{const q=new URLSearchParams({folder,query,unread:String(smart==='unread'),starred:String(smart==='starred')});if(labelFilter)q.set('labelId',labelFilter);if(customFolderId)q.set('customFolderId',customFolderId);if(smartBucket)q.set('smartBucket',smartBucket);rows=(await api('GET','/mail/accounts/'+mailbox+'/messages?'+q)).messages}
  if(disposed||seq!==generation)return;status.textContent=rows.length?'':t.empty;
  for(const m of rows){const draft=folder==='drafts',b=button('',()=>draft?void openDraft(m.id):void openMail(m.id),'dm-row');b.dataset.messageId=m.id;b.setAttribute('aria-selected',String(selected===m.id));if(!draft&&!m.isRead)b.classList.add('dm-unread');const line=node('div',undefined,'dm-row-line');line.append(node('span',draft?t.drafts:m.sender),node('time',stamp(m.receivedAt,locale)));b.append(line,node('strong',draft?m.envelope.subject:m.subject),node('span',draft?m.bodyText:m.preview,'dm-row-preview'));list.append(b)}
 }catch{if(seq===generation&&!disposed){status.textContent=t.error;list.replaceChildren()}}}
 function drawMail(m){
  reader.replaceChildren();const actions=node('div',undefined,'dm-reader-actions');
  actions.append(button(m.isRead?t.unread:t.read,()=>void change(m,{read:!m.isRead})),button(m.isStarred?t.unstar:t.star,()=>void change(m,{starred:!m.isStarred})));
  if(onShare)actions.append(button(t.share,()=>onShare(m)));if(typeof loadProjects==='function')actions.append(button(projectCopy.links,()=>void manageProjectLinks(m)));
  actions.append(button(personalCopy.label,()=>void assignLabels(m)));if(!['trash','spam'].includes(m.folder))actions.append(button(organize.move,()=>void moveToFolder(m)));if(smartPref?.enabled&&m.folder==='inbox')actions.append(button(organize.classify,()=>void classifyMail(m)));
  for(const kind of ['reply','reply_all','forward'])actions.append(button(replyLabels[kind],()=>void beginReply(m,kind)));
  const h=node('h2',m.subject),metadata=node('div',undefined,'dm-mail-meta');metadata.append(node('div',t.from+': '+m.sender),node('time',stamp(m.receivedAt,locale)));
  for(const kind of ['to','cc','bcc']){const vals=m.recipients.filter(x=>x.kind===kind).map(x=>x.address);if(vals.length)metadata.append(node('div',t[kind]+': '+vals.join(', ')))}
  if(onOpenSettings){const back=button(locale==='ko'?'목록으로':locale==='vi'?'Quay lại danh sách':'Back to list',()=>{root.dataset.mailReader='false'},'dm-reader-back');reader.append(back,h,metadata,actions,node('p',m.bodyText,'dm-body'))}else reader.append(actions,h,metadata,node('p',m.bodyText,'dm-body'));if(m.attachments?.length)reader.append(attachmentList(m.attachments,{locale,api,path:'/mail/messages/'+m.id+'/attachments'}));
 }
 async function openMail(id,{markRead=true}={}){if(onOpenSettings)root.dataset.mailReader='true';const seq=++detailGeneration;selected=id;for(const b of list.children)b.setAttribute('aria-selected',String(b.dataset.messageId===id));reader.textContent=t.loading;try{
  let m=await api('GET','/mail/messages/'+id);if(disposed||seq!==detailGeneration)return;
  if(markRead&&!m.isRead){const updated=await api('PATCH','/mail/messages/'+id+'/state',{expectedRevision:m.revision,read:true});m={...m,...updated}}
  if(disposed||seq!==detailGeneration)return;drawMail(m);void refresh()
 }catch{if(!disposed&&seq===detailGeneration)reader.textContent=t.error}}
 async function change(m,patch){try{await api('PATCH','/mail/messages/'+m.id+'/state',{expectedRevision:m.revision,...patch});await openMail(m.id,{markRead:false})}catch{status.textContent=t.error}}
 async function beginReply(m,kind){
  try{
   const chosen=mailbox,senders=(await api('GET','/mail/accounts/'+m.mailboxId+'/senders')).senders;
   if(disposed||chosen!==mailbox)return;
   if(!senders.length){status.textContent=t.invalid;return}
   const d=node('dialog',undefined,'dm-compose'),h=node('h3',replyLabels[kind]),field=node('label',replyLabels.choose),sel=node('select'),err=node('p',undefined,'dm-error');err.setAttribute('role','alert');
   for(const x of senders){const o=node('option',x.address);o.value=x.id;sel.append(o)}field.append(sel);
   let submitted=false,op=crypto.randomUUID(),payload;
   const create=button(t.compose,async()=>{if(!submitted){payload={kind,sourceVersion:m.sourceVersion,senderIdentityId:sel.value};submitted=true;sel.disabled=true}create.disabled=true;cancel.disabled=true;try{const draft=await api('POST','/mail/messages/'+m.id+'/reply-drafts',payload,{idempotencyKey:op});d.close();await openDraft(draft.id)}catch{create.disabled=false;cancel.disabled=false;err.textContent=t.invalid}},'dm-primary'),cancel=button(t.cancel,()=>d.close());
   d.append(h,field,err,cancel,create);root.append(d);d.addEventListener('cancel',e=>{if(cancel.disabled)e.preventDefault()});d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{status.textContent=t.invalid}
 }
 async function openDraft(id){
  try{
   const chosen=mailbox,senders=(await api('GET','/mail/accounts/'+chosen+'/senders')).senders;
   const current=id?await api('GET','/mail/drafts/'+id):null;if(disposed||mailbox!==chosen)return;
   if(!senders.length){status.textContent=t.invalid;return}
   const dialog=node('dialog',undefined,'dm-compose'),form=node('form'),h=node('h3',t.compose),sender=node('select'),error=node('p',undefined,'dm-error');error.setAttribute('role','alert');
   for(const v of senders){const o=node('option',v.address);o.value=v.id;sender.append(o)}if(current)sender.value=current.senderIdentityId;sender.disabled=!!current;
   const field=(label,input)=>{const l=node('label',undefined,'dm-field');l.append(node('span',label),input);form.append(l)};
   const input=(type,value='')=>{const x=node('input');x.type=type;x.value=value;return x};
   form.append(h);field(t.from,sender);const to=input('text',current?.envelope.to.join(', ')),cc=input('text',current?.envelope.cc.join(', ')),bcc=input('text',current?.envelope.bcc.join(', ')),subject=input('text',current?.envelope.subject);field(t.to,to);field(t.cc,cc);field(t.bcc,bcc);field(t.subject,subject);const body=node('textarea');body.value=current?.bodyText??'';field(t.body,body);
   const tools=node('div',undefined,'dm-compose-actions');form.append(tools);
   for(const k of ['contact','template','signature']){const b=button(personalCopy[k],async()=>{try{const r=await api('GET','/mail/accounts/'+chosen+'/personal/'+k);if(!dialog.open)return;for(const old of tools.querySelectorAll('select'))old.remove();const sel=node('select');sel.setAttribute('aria-label',personalCopy[k]);const empty=node('option',personalCopy.apply);empty.value='';sel.append(empty);for(const e of r.entries){const o=node('option',e.value.name);o.value=e.id;sel.append(o)}sel.onchange=()=>{const item=r.entries.find(x=>x.id===sel.value);if(!item)return;if(k==='contact')to.value=[to.value,item.value.address].filter(Boolean).join(', ');if(k==='signature')body.value+='\n'+item.value.bodyText;if(k==='template'){subject.value=item.value.subject;body.value=item.value.bodyText}sel.remove()};tools.append(sel)}catch{error.textContent=t.invalid}});tools.append(b)}

   if(onOpenSettings)dialog.classList.add('dm-native-compose');const foot=node('div',undefined,'dm-compose-actions'),save=node('button',t.save,'dm-primary');save.type='submit';foot.append(button(t.cancel,()=>dialog.close()),save);form.append(node('p',t.fixture,'dm-hint'),error,foot);dialog.append(form);root.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
   const split=s=>s.split(',').map(x=>x.trim()).filter(Boolean);
   form.onsubmit=async e=>{e.preventDefault();save.disabled=true;error.textContent='';try{const data={mailboxId:chosen,senderIdentityId:sender.value,envelope:{to:split(to.value),cc:split(cc.value),bcc:split(bcc.value),subject:subject.value},bodyText:body.value};if(current)await api('PATCH','/mail/drafts/'+current.id,{...data,expectedRevision:current.revision});else await api('POST','/mail/drafts',data);dialog.close();folder='drafts';selected=null;reader.textContent=t.draftSaved;void refresh()}catch{error.textContent=t.invalid;save.disabled=false}}
  }catch{status.textContent=t.error}
 }
 void (async()=>{await refresh();if(!initialMessageId||disposed)return;try{const v=await api('GET','/mail/messages/'+encodeURIComponent(initialMessageId));if(disposed||!accounts.some(x=>x.id===v.mailboxId))return;mailbox=v.mailboxId;accountSelect.value=mailbox;folder=v.folder;selected=null;await refresh();if(!disposed)await openMail(v.id)}catch{if(!disposed)status.textContent=t.unavailable}})();return {refresh,applyPreferences(p){options={...options,...p};applyStyle()},dispose(){disposed=true;generation++;detailGeneration++;root.replaceChildren();root.classList.remove('dice-mail-module','dm-native-shell');delete root.dataset.mailLayout;delete root.dataset.mailDensity;delete root.dataset.mailReader}}
}
