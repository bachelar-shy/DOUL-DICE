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
  if(api&&path){const b=button(locale==='ko'?'저장':locale==='vi'?'Tải xuống':'Download',async()=>{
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
 if(message.attachments?.length){attach.append(node('h4',attachmentLabel(locale)));for(const a of message.attachments){const l=node('label',undefined,'dm-share-option'),cb=node('input');cb.type='checkbox';cb.onchange=()=>{if(cb.checked)attachmentIds.add(a.id);else attachmentIds.delete(a.id)};l.append(cb,node('span',a.name));attach.append(l)}}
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
  note.disabled=submitted;for(const cb of attach.querySelectorAll('input'))cb.disabled=submitted;send.disabled=!chosen.size||busy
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
export function mountMail(root,{api,locale='en',onShare=null}){
 const t=labels[locale]??labels.en;
 const replyLabels=locale==='ko'?{reply:'회신',reply_all:'전체 회신',forward:'전달',choose:'발신 계정 선택'}:locale==='vi'?{reply:'Trả lời',reply_all:'Trả lời tất cả',forward:'Chuyển tiếp',choose:'Chọn người gửi'}:{reply:'Reply',reply_all:'Reply all',forward:'Forward',choose:'Choose sender'};
 root.replaceChildren();root.classList.add('dice-mail-module');let mailbox='',folder='inbox',query='',selected=null,accounts=[],generation=0,detailGeneration=0,disposed=false;
 const head=node('header',undefined,'dm-header'),heading=node('h2',t.mail),accountSelect=node('select'),search=node('input'),compose=button(t.compose,()=>void openDraft(),'dm-primary');
 accountSelect.setAttribute('aria-label',t.mail);search.type='search';search.placeholder=t.search;search.setAttribute('aria-label',t.search);head.append(heading,accountSelect,search,compose);
 const grid=node('div',undefined,'dm-layout'),nav=node('nav',undefined,'dm-folders'),list=node('section',undefined,'dm-list'),reader=node('section',t.choose,'dm-reader'),status=node('div',undefined,'dm-status');
 status.setAttribute('role','status');const navButtons={};for(const f of ['inbox','sent','drafts','archive','trash','spam','all']){const b=button(t[f],()=>{folder=f;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()});navButtons[f]=b;nav.append(b)}
 grid.append(nav,list,reader);root.append(head,status,grid);
 accountSelect.onchange=()=>{mailbox=accountSelect.value;selected=null;detailGeneration++;reader.textContent=t.choose;void refresh()};search.oninput=()=>{query=search.value;void refresh()};
 async function refresh(){const seq=++generation;status.textContent=t.loading;try{
  const result=await api('GET','/mail/accounts');if(disposed||seq!==generation)return;accounts=result.mailboxes;if(!accounts.some(a=>a.id===mailbox)){mailbox=accounts[0]?.id??'';selected=null;detailGeneration++;reader.textContent=t.choose}
  accountSelect.replaceChildren();for(const m of accounts){const o=node('option',m.address);o.value=m.id;accountSelect.append(o)}accountSelect.value=mailbox;compose.disabled=!mailbox;for(const [f,b] of Object.entries(navButtons))b.setAttribute('aria-pressed',String(folder===f));list.replaceChildren();
  if(!mailbox){status.textContent=t.noAccount;return}
  let rows;if(folder==='drafts'){rows=(await api('GET','/mail/accounts/'+mailbox+'/drafts')).drafts.filter(d=>!query||d.envelope.subject.toLowerCase().includes(query.toLowerCase()))}
  else{const q=new URLSearchParams({folder,query});rows=(await api('GET','/mail/accounts/'+mailbox+'/messages?'+q)).messages}
  if(disposed||seq!==generation)return;status.textContent=rows.length?'':t.empty;
  for(const m of rows){const draft=folder==='drafts',b=button('',()=>draft?void openDraft(m.id):void openMail(m.id),'dm-row');b.dataset.messageId=m.id;b.setAttribute('aria-selected',String(selected===m.id));if(!draft&&!m.isRead)b.classList.add('dm-unread');const line=node('div',undefined,'dm-row-line');line.append(node('span',draft?t.drafts:m.sender),node('time',stamp(m.receivedAt,locale)));b.append(line,node('strong',draft?m.envelope.subject:m.subject),node('span',draft?m.bodyText:m.preview,'dm-row-preview'));list.append(b)}
 }catch{if(seq===generation&&!disposed){status.textContent=t.error;list.replaceChildren()}}}
 function drawMail(m){
  reader.replaceChildren();const actions=node('div',undefined,'dm-reader-actions');
  actions.append(button(m.isRead?t.unread:t.read,()=>void change(m,{read:!m.isRead})),button(m.isStarred?t.unstar:t.star,()=>void change(m,{starred:!m.isStarred})));
  if(onShare)actions.append(button(t.share,()=>onShare(m)));
  for(const kind of ['reply','reply_all','forward'])actions.append(button(replyLabels[kind],()=>void beginReply(m,kind)));
  const h=node('h2',m.subject),metadata=node('div',undefined,'dm-mail-meta');metadata.append(node('div',t.from+': '+m.sender),node('time',stamp(m.receivedAt,locale)));
  for(const kind of ['to','cc','bcc']){const vals=m.recipients.filter(x=>x.kind===kind).map(x=>x.address);if(vals.length)metadata.append(node('div',t[kind]+': '+vals.join(', ')))}
  reader.append(actions,h,metadata,node('p',m.bodyText,'dm-body'));if(m.attachments?.length)reader.append(attachmentList(m.attachments,{locale,api,path:'/mail/messages/'+m.id+'/attachments'}));
 }
 async function openMail(id,{markRead=true}={}){const seq=++detailGeneration;selected=id;for(const b of list.children)b.setAttribute('aria-selected',String(b.dataset.messageId===id));reader.textContent=t.loading;try{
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
   const foot=node('div',undefined,'dm-compose-actions'),save=node('button',t.save,'dm-primary');save.type='submit';foot.append(button(t.cancel,()=>dialog.close()),save);form.append(node('p',t.fixture,'dm-hint'),error,foot);dialog.append(form);root.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
   const split=s=>s.split(',').map(x=>x.trim()).filter(Boolean);
   form.onsubmit=async e=>{e.preventDefault();save.disabled=true;error.textContent='';try{const data={mailboxId:chosen,senderIdentityId:sender.value,envelope:{to:split(to.value),cc:split(cc.value),bcc:split(bcc.value),subject:subject.value},bodyText:body.value};if(current)await api('PATCH','/mail/drafts/'+current.id,{...data,expectedRevision:current.revision});else await api('POST','/mail/drafts',data);dialog.close();folder='drafts';selected=null;reader.textContent=t.draftSaved;void refresh()}catch{error.textContent=t.invalid;save.disabled=false}}
  }catch{status.textContent=t.error}
 }
 void refresh();return {refresh,dispose(){disposed=true;generation++;detailGeneration++;root.replaceChildren();root.classList.remove('dice-mail-module')}}
}
