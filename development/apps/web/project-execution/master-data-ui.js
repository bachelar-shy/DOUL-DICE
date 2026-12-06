import {displayAmount} from './monograph-shell.js';
// View-level authorization is convenience only; every server operation rechecks ACL.
const L={
 en:{roles:'Roles & rates',parties:'Organization directory',linked:'Linked organization contacts',legacy:'Earlier project-scoped records remain below. No automatic merge.',adminOnly:'Organization master data requires a super administrator.',directoryNotice:'One organization record can be a client and a consultant. Codes are permanent; matching names do not merge records.',rateNotice:'Effective-dated declared billing rates, not compensation. Existing work records are not revalued.',addParty:'Add organization party',editParty:'Edit organization party',addContact:'Add contact',editContact:'Edit contact',addRole:'Add role',editRole:'Edit role',addRate:'Add effective rate',assign:'Assign role',history:'Rate history',assignmentHistory:'Employee role history',party:'Organization party',contact:'Contact',code:'Code',name:'Display name',company:'Company',person:'Person',type:'Type',client:'Client',consultant:'Consultant',active:'Active',inactive:'Inactive',status:'Status',note:'Note',reason:'Reason',first:'First name',last:'Last name',email:'Email',phone:'Phone',role:'Role',employee:'Employee',date:'Effective from',asOf:'As of',rate:'Billing rate / hour (minor units)',currentRate:'Current billing rate / hour',currency:'Currency (ISO)',scale:'Minor unit scale',none:'None',yes:'Yes',no:'No',save:'Save',cancel:'Cancel',edit:'Edit',search:'Search directory',link:'Link organization party',editLink:'Edit linked party',linkedRole:'Project role',feePlan:'Project fee plan',editFee:'Edit project fee plan',phaseFee:'Phase fee allocation',editPhase:'Edit phase fee',feeType:'Fee type',fixed:'Fixed fee',hourly:'Hourly fee',hybrid:'Hybrid fee',services:'Firm services',consultants:'Consultant fees',direct:'Direct expense allowance',total:'Total planned fees',allocated:'Allocated service fees',unallocated:'Unallocated service fees',percent:'Service fee allocation %',budget:'Phase budget (minor units, net)',phaseType:'Phase type',phase:'Phase',linkedPhase:'Linked phase',start:'Start',finish:'Finish',source:'Source reference',cost:'Blended cost / hour (minor units)',planNotice:'Declared net fee plan, not signed contract or accounting approval. Phase amounts use the existing budget ledger. Explicit zero is distinct from missing.',noPlan:'No declared project fee plan. Existing budgets have not been changed.',unknown:'Unknown',empty:'No records',denied:'Not authorized or unavailable. Refresh and review.',invalid:'Unable to save: check permission, revision, currency, allocation limit, linked phase and required fields.',contactInactive:'Contact inactive',roleInactive:'Role inactive',unlink:'Remove link',projectNote:'Only actively linked organization contacts are visible to project members.',loading:'Loading',feeMinor:'Firm services (minor units, net)',consultantMinor:'Consultant fees (minor units, net)',directMinor:'Direct expenses (minor units, net)'},
 ko:{roles:'직급·단가',parties:'전사 거래처 원장',linked:'연결된 전사 거래처',legacy:'기존 프로젝트별 기록은 아래에 유지됩니다. 자동 병합하지 않습니다.',adminOnly:'전사 원장은 전역 관리자만 관리할 수 있습니다.',directoryNotice:'하나의 거래처가 발주처와 협력사 역할을 함께 가질 수 있습니다. 코드는 변경하지 않으며 명칭만으로 병합하지 않습니다.',rateNotice:'적용일별 청구 단가입니다. 급여가 아니며 기존 공수는 재계산하지 않습니다.',addParty:'거래처 등록',editParty:'거래처 수정',addContact:'담당자 등록',editContact:'담당자 수정',addRole:'직급 등록',editRole:'직급 수정',addRate:'적용 단가 등록',assign:'직급 배정',history:'단가 이력',assignmentHistory:'직원 직급 이력',party:'거래처',contact:'담당자',code:'코드',name:'표시 명칭',company:'회사',person:'개인',type:'유형',client:'발주처',consultant:'협력사',active:'활성',inactive:'비활성',status:'상태',note:'비고',reason:'변경 사유',first:'이름',last:'성',email:'이메일',phone:'전화',role:'직급',employee:'직원',date:'적용 시작일',asOf:'기준일',rate:'시간당 청구단가 (최소 통화 단위)',currentRate:'현재 시간당 청구단가',currency:'통화 (ISO)',scale:'소수 자릿수',none:'없음',yes:'예',no:'아니요',save:'저장',cancel:'취소',edit:'수정',search:'거래처 검색',link:'전사 거래처 연결',editLink:'연결 거래처 수정',linkedRole:'프로젝트 역할',feePlan:'프로젝트 용역비 계획',editFee:'용역비 계획 수정',phaseFee:'단계별 용역비 배분',editPhase:'단계 용역비 수정',feeType:'계약 유형',fixed:'고정 용역비',hourly:'시간제 용역비',hybrid:'혼합 용역비',services:'자사 용역비',consultants:'협력사 용역비',direct:'직접비 계획',total:'총 계획 용역비',allocated:'배분된 자사 용역비',unallocated:'미배분 자사 용역비',percent:'자사 용역비 배분율',budget:'단계 예산 (최소 통화 단위, 세전)',phaseType:'단계 유형',phase:'수행 단계',linkedPhase:'연결 단계',start:'착수',finish:'완료',source:'근거',cost:'시간당 혼합 원가 (최소 통화 단위)',planNotice:'세전 계획액입니다. 계약 확정액이나 회계 승인액이 아닙니다. 기존 예산 원장을 사용하며 0과 미입력을 구분합니다.',noPlan:'등록된 용역비 계획 없음. 기존 예산은 변경되지 않았습니다.',unknown:'미확인',empty:'등록된 기록 없음',denied:'권한이 없거나 조회할 수 없습니다.',invalid:'저장 실패: 권한, 최신 버전, 통화, 배분 한도, 연결 단계와 필수 항목을 확인하세요.',contactInactive:'비활성 담당자',roleInactive:'비활성 직급',unlink:'연결 해제',projectNote:'프로젝트 구성원은 활성 연결된 전사 거래처만 조회합니다.',loading:'조회 중',feeMinor:'자사 용역비 (최소 통화 단위, 세전)',consultantMinor:'협력사 용역비 (최소 통화 단위, 세전)',directMinor:'직접비 (최소 통화 단위, 세전)'},
 vi:{roles:'Vai trò & đơn giá',parties:'Danh bạ công ty',linked:'Đối tác được liên kết',legacy:'Giữ hồ sơ theo dự án cũ bên dưới; không tự động gộp.',adminOnly:'Chỉ quản trị viên cấp cao quản lý danh mục chung.',directoryNotice:'Một đối tác có thể là khách hàng và tư vấn. Mã cố định; không gộp theo tên.',rateNotice:'Đơn giá tính phí theo ngày hiệu lực, không phải lương. Không tính lại giờ công cũ.',addParty:'Thêm đối tác',editParty:'Sửa đối tác',addContact:'Thêm liên hệ',editContact:'Sửa liên hệ',addRole:'Thêm vai trò',editRole:'Sửa vai trò',addRate:'Thêm đơn giá hiệu lực',assign:'Gán vai trò',history:'Lịch sử đơn giá',assignmentHistory:'Lịch sử vai trò nhân viên',party:'Đối tác',contact:'Liên hệ',code:'Mã',name:'Tên hiển thị',company:'Công ty',person:'Cá nhân',type:'Loại',client:'Khách hàng',consultant:'Tư vấn',active:'Hoạt động',inactive:'Ngừng hoạt động',status:'Trạng thái',note:'Ghi chú',reason:'Lý do',first:'Tên',last:'Họ',email:'Email',phone:'Điện thoại',role:'Vai trò',employee:'Nhân viên',date:'Hiệu lực từ',asOf:'Ngày tham chiếu',rate:'Đơn giá / giờ (đơn vị nhỏ nhất)',currentRate:'Đơn giá hiện tại / giờ',currency:'Tiền tệ (ISO)',scale:'Số chữ số thập phân',none:'Không',yes:'Có',no:'Không',save:'Lưu',cancel:'Hủy',edit:'Sửa',search:'Tìm danh bạ',link:'Liên kết đối tác',editLink:'Sửa liên kết',linkedRole:'Vai trò trong dự án',feePlan:'Kế hoạch phí dự án',editFee:'Sửa kế hoạch phí',phaseFee:'Phân bổ phí theo giai đoạn',editPhase:'Sửa phí giai đoạn',feeType:'Loại phí',fixed:'Phí cố định',hourly:'Phí theo giờ',hybrid:'Phí hỗn hợp',services:'Phí dịch vụ nội bộ',consultants:'Phí tư vấn',direct:'Dự kiến chi phí trực tiếp',total:'Tổng phí kế hoạch',allocated:'Phí dịch vụ đã phân bổ',unallocated:'Phí dịch vụ chưa phân bổ',percent:'Tỷ lệ phân bổ phí',budget:'Ngân sách giai đoạn (đơn vị nhỏ nhất, trước thuế)',phaseType:'Loại giai đoạn',phase:'Giai đoạn',linkedPhase:'Giai đoạn liên kết',start:'Bắt đầu',finish:'Kết thúc',source:'Nguồn',cost:'Chi phí hỗn hợp / giờ (đơn vị nhỏ nhất)',planNotice:'Kế hoạch trước thuế, không phải hợp đồng đã ký hoặc phê duyệt kế toán. Dùng sổ ngân sách hiện có; phân biệt 0 và chưa nhập.',noPlan:'Chưa có kế hoạch phí. Không thay đổi ngân sách cũ.',unknown:'Chưa rõ',empty:'Chưa có dữ liệu',denied:'Không có quyền hoặc không truy cập được.',invalid:'Không lưu được: kiểm tra quyền, phiên bản, tiền tệ, giới hạn phân bổ, giai đoạn liên kết và trường bắt buộc.',contactInactive:'Liên hệ ngừng hoạt động',roleInactive:'Vai trò ngừng hoạt động',unlink:'Gỡ liên kết',projectNote:'Thành viên chỉ xem đối tác chung có liên kết đang hoạt động.',loading:'Đang tải',feeMinor:'Phí nội bộ (đơn vị nhỏ nhất, trước thuế)',consultantMinor:'Phí tư vấn (đơn vị nhỏ nhất, trước thuế)',directMinor:'Chi phí trực tiếp (đơn vị nhỏ nhất, trước thuế)'}
};
export const masterLabels=locale=>L[locale]??L.en;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(cls)e.className=cls;return e};
const button=(text,action)=>{const e=el('button',text);e.type='button';e.onclick=action;return e};
const input=(type,value='',max)=>{const e=el('input');e.type=type;if(type==='checkbox')e.checked=!!value;else e.value=value??'';if(max)e.maxLength=max;return e};
const select=(items,value)=>{const e=el('select');for(const [k,v] of items){const o=el('option',v);o.value=k;e.append(o)}if(value!=null)e.value=value;return e};
const field=(f,title,x,required=false)=>{const l=el('label');l.append(el('span',title),x);x.setAttribute('aria-label',title);x.required=required;f.append(l);return x};
const nullable=v=>v.trim()||null;
const money=(v,s,c)=>displayAmount(v,s,c)??'—';
const pct=(v,total)=>v==null||total==null||BigInt(total)===0n?'—':((BigInt(v)*1000n/BigInt(total))/10n).toString()+'.'+((BigInt(v)*1000n/BigInt(total))%10n).toString()+'%';
export function createMasterUI({locale,api,localDate,isValid,refresh,openDialog,closeDialog,section,table,openProject,addPhase,editPhase}){
 const t=masterLabels(locale),firm='/api/admin/projects/master-data/',path=(p,s)=>'/api/projects/'+encodeURIComponent(p.id)+'/execution/master-data/'+s,
  post=(url,body,op)=>api('POST',url,body,{idempotencyKey:op}),txt=(v)=>t[v]??v??t.unknown,status=v=>v?t.active:t.inactive,
  roleOf=x=>x.is_client&&x.is_consultant?t.client+' / '+t.consultant:x.is_client?t.client:t.consultant;
 function dialog(title,build,submit){
  if(!isValid())return;
  const d=el('dialog',null,'mono-master-dialog'),form=el('form'),fields=el('div',null,'mono-master-fields'),footer=el('div',null,'execution-actions'),err=el('p');err.setAttribute('role','alert');
  const values=build(fields),save=el('button',t.save),cancel=button(t.cancel,()=>{if(!busy)closeDialog()});save.type='submit';let busy=false,operation=crypto.randomUUID();
  footer.append(err,cancel,save);form.append(el('h3',title),fields,footer);d.append(form);form.addEventListener('input',()=>{if(!busy)operation=crypto.randomUUID()});
  form.onsubmit=async event=>{event.preventDefault();if(busy||!isValid()||!d.open)return;busy=true;save.disabled=cancel.disabled=true;err.textContent=t.loading;try{await submit(values,operation);if(isValid()&&d.open){closeDialog();refresh()}}catch{if(d.open){err.textContent=t.invalid;save.disabled=cancel.disabled=false}}finally{busy=false}};
  d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)closeDialog()});openDialog(d);
 }
 const fText=(f,key,v='',max=200,required=true)=>field(f,t[key],input('text',v,max),required);
 const fReason=f=>fText(f,'reason','',500);
 const fMoney=(f,label,v='',required=true)=>{const x=input('text',v,30);x.pattern='0|[1-9][0-9]{0,29}';x.inputMode='numeric';return field(f,t[label],x,required)};
 const fActive=(f,v=true)=>field(f,t.status,select([['true',t.active],['false',t.inactive]],String(v)),true);
 const fCurrency=(f,v='')=>{const x=fText(f,'currency',v,3);x.pattern='[A-Z]{3}';return x};
 const fScale=(f,v=0)=>{const x=input('number',v);x.min='0';x.max='6';x.step='1';return field(f,t.scale,x,true)};
 function partyEditor(role,x=null){
  const id=x?.id??crypto.randomUUID();dialog(x?t.editParty:t.addParty,f=>{
   const code=fText(f,'code',x?.code,80);if(x)code.readOnly=true;return {code,name:fText(f,'name',x?.display_name),type:field(f,t.type,select([['company',t.company],['person',t.person]],x?.party_type??'company'),true),
    client:field(f,t.client,input('checkbox',x?.is_client??role==='client')),consultant:field(f,t.consultant,input('checkbox',x?.is_consultant??role==='consultant')),
    active:fActive(f,x?.active),note:fText(f,'note',x?.note,500,false),reason:fReason(f)}
  },(a,op)=>post(firm+'parties/'+id,{expected_revision:x?.revision??0,value:{code:a.code.value,display_name:a.name.value,party_type:a.type.value,is_client:a.client.checked,is_consultant:a.consultant.checked,active:a.active.value==='true',note:nullable(a.note.value),reason:a.reason.value}},op))
 }
 function contactEditor(p,x=null){const id=x?.id??crypto.randomUUID();dialog(x?t.editContact:t.addContact,f=>({first:fText(f,'first',x?.first_name,100,false),last:fText(f,'last',x?.last_name,100,false),name:fText(f,'name',x?.display_name),email:field(f,t.email,input('email',x?.email,200)),phone:field(f,t.phone,input('tel',x?.phone,80)),active:fActive(f,x?.active),reason:fReason(f)}),(a,op)=>post(firm+'contacts/'+id,{expected_revision:x?.revision??0,value:{party_id:p.id,first_name:nullable(a.first.value),last_name:nullable(a.last.value),display_name:a.name.value,email:nullable(a.email.value),phone:nullable(a.phone.value),active:a.active.value==='true',reason:a.reason.value}},op))}
 async function directory(parent,role){
  const data=await api('GET',firm+'parties');if(!isValid())return;
  const g=section(parent,t.parties);g.header.append(button(t.addParty,()=>partyEditor(role)));g.box.append(el('p',t.directoryNotice));
  const q=input('search');q.placeholder=t.search;q.setAttribute('aria-label',t.search);g.box.append(q);const out=el('div');g.box.append(out);
  function draw(){if(!isValid())return;out.replaceChildren();const term=q.value.trim().toLocaleLowerCase(),ps=data.parties.filter(x=>x[role==='client'?'is_client':'is_consultant']&&(!term||(x.code+' '+x.display_name).toLocaleLowerCase().includes(term)));
   if(!ps.length){out.append(el('p',t.empty));return}
   for(const p of ps){const box=el('section',null,'mono-master-party'),h=el('header');h.append(el('strong',p.code+' / '+p.display_name),el('span',roleOf(p)+' · '+status(p.active)),button(t.editParty,()=>partyEditor(role,p)));if(p.active)h.append(button(t.addContact,()=>contactEditor(p)));box.append(h);const contacts=data.contacts.filter(c=>c.party_id===p.id);if(contacts.length)table(box,[t.contact,t.email,t.phone,t.status,t.edit],contacts.map(c=>[c.display_name,c.email,c.phone,status(c.active),button(t.editContact,()=>contactEditor(p,c))]));else box.append(el('p',t.empty));out.append(box)}
  }q.oninput=draw;draw()
 }
 function roleEditor(r=null){const id=r?.id??crypto.randomUUID();dialog(r?t.editRole:t.addRole,f=>{const code=fText(f,'code',r?.code,80);if(r)code.readOnly=true;return {code,name:fText(f,'name',r?.display_name,160),active:fActive(f,r?.active),reason:fReason(f)}},(a,op)=>post(firm+'roles/'+id,{expected_revision:r?.revision??0,value:{code:a.code.value,display_name:a.name.value,active:a.active.value==='true',reason:a.reason.value}},op))}
 function rateEditor(r){dialog(t.addRate+' / '+r.display_name,f=>({date:field(f,t.date,input('date',localDate),true),currency:fCurrency(f,r.current_rate?.currency),scale:fScale(f,r.current_rate?.scale??0),rate:fMoney(f,'rate',r.current_rate?.billing_minor),reason:fReason(f)}),(a,op)=>post(firm+'rates/'+r.id,{effective_from:a.date.value,currency:a.currency.value,scale:Number(a.scale.value),billing_minor:a.rate.value,reason:a.reason.value},op))}
 function assignEditor(data,person){dialog(t.assign+' / '+person.name,f=>({role:field(f,t.role,select([['',t.none],...data.roles.filter(x=>x.active).map(x=>[x.id,x.display_name])],person.role_id??'')),date:field(f,t.date,input('date',localDate),true),reason:fReason(f)}),(a,op)=>post(firm+'assignments',{person_id:person.id,effective_from:a.date.value,role_id:a.role.value||null,reason:a.reason.value},op))}
 async function roles(parent){
  parent.append(el('p',t.rateNotice));const date=field(parent,t.asOf,input('date',localDate),true),out=el('div');parent.append(out);let request=0;
  async function load(){const seq=++request;out.replaceChildren(el('p',t.loading));try{const data=await api('GET',firm+'roles?asOf='+encodeURIComponent(date.value));if(!isValid()||seq!==request)return;out.replaceChildren();
   const g=section(out,t.roles);g.header.append(button(t.addRole,()=>roleEditor()));table(g.box,[t.code,t.role,t.status,t.currentRate,t.date,t.edit],data.roles.map(r=>{const a=el('div',null,'execution-actions');a.append(button(t.editRole,()=>roleEditor(r)));if(r.active)a.append(button(t.addRate,()=>rateEditor(r)));return [r.code,r.display_name,status(r.active),money(r.current_rate?.billing_minor,r.current_rate?.scale,r.current_rate?.currency),r.current_rate?.effective_from,a]}));
   const names=new Map(data.roles.map(r=>[r.id,r.display_name])),people=new Map(data.people.map(p=>[p.id,p.name])),h=section(out,t.history);table(h.box,[t.role,t.date,t.currentRate,t.reason],data.rates.map(r=>[names.get(r.role_id)??r.role_id,r.effective_from,money(r.billing_minor,r.scale,r.currency),r.reason]));
   const staff=section(out,t.employee);table(staff.box,[t.employee,t.role,t.edit],data.people.map(p=>[p.name,names.get(p.role_id)??t.none,button(t.assign,()=>assignEditor(data,p))]));
   const log=section(out,t.assignmentHistory);table(log.box,[t.employee,t.date,t.role,t.reason],data.assignments.map(a=>[people.get(a.person_id)??a.person_id,a.effective_from,names.get(a.role_id)??t.none,a.reason]));
  }catch{if(isValid()&&seq===request)out.replaceChildren(el('p',t.denied))}}
  date.onchange=()=>{if(date.value)void load()};await load()
 }
 function linkEditor(p,data,existing=null){
  const choices=data.parties.filter(x=>x.active||x.id===existing?.party_id);if(!choices.length){return}
  dialog(existing?t.editLink:t.link,f=>{
   const party=field(f,t.party,select(choices.map(x=>[x.id,x.code+' / '+x.display_name]),existing?.party_id),true);party.disabled=!!existing;
   const role=field(f,t.linkedRole,select([]),true),contact=field(f,t.contact,select([])),active=fActive(f,existing?.active),reason=fReason(f);
   function change(){const selected=choices.find(x=>x.id===party.value);if(!selected)return;role.replaceChildren(...[['client',selected.is_client],['consultant',selected.is_consultant]].filter(([k,b])=>b||k===existing?.party_role).map(([k])=>{const o=el('option',t[k]);o.value=k;return o}));if(existing){role.value=existing.party_role;role.disabled=true}
    contact.replaceChildren(...[['',t.none],...data.contacts.filter(c=>c.party_id===selected.id&&(c.active||c.id===existing?.contact_id)).map(c=>[c.id,c.display_name])].map(([k,v])=>{const o=el('option',v);o.value=k;return o}));if(existing?.contact_id)contact.value=existing.contact_id}
   party.onchange=change;change();return {party,role,contact,active,reason}
  },(a,op)=>post(path(p,'parties/'+a.party.value),{expected_revision:existing?.revision??0,value:{party_role:a.role.value,contact_id:a.contact.value||null,active:a.active.value==='true',reason:a.reason.value}},op))
 }
 async function linked(parent,p){
  const data=await api('GET',path(p,'parties'));if(!isValid())return;
  const g=section(parent,t.linked);g.box.append(el('p',t.projectNote));let master=null;
  if(data.can_link){master=await api('GET',firm+'parties').catch(()=>null);if(!isValid())return;if(master?.parties.some(x=>x.active))g.header.append(button(t.link,()=>linkEditor(p,master)))}
  if(data.items.length)table(g.box,[t.linkedRole,t.party,t.contact,t.email,t.phone,t.status,t.edit],data.items.map(r=>[t[r.party_role],r.code+' / '+r.display_name,r.contact_active===false?t.contactInactive:r.contact_name,r.contact_active===false?null:r.email,r.contact_active===false?null:r.phone,status(r.active&&r.party_active),master?button(t.editLink,()=>linkEditor(p,master,r)):null]));else g.box.append(el('p',t.empty));
  g.box.append(el('p',t.legacy))
 }
 function feeEditor(p,x){const plan=x.plan;dialog(t.editFee,f=>{f.append(el('p',t.planNotice));return {type:field(f,t.feeType,select([['fixed',t.fixed],['hourly',t.hourly],['hybrid',t.hybrid]],plan?.fee_type??'fixed'),true),currency:fCurrency(f,plan?.currency),scale:fScale(f,plan?.scale??0),services:fMoney(f,'feeMinor',plan?.services_minor),consultants:fMoney(f,'consultantMinor',plan?.consultants_minor),direct:fMoney(f,'directMinor',plan?.direct_minor),source:fText(f,'source',plan?.source,240),reason:fReason(f)}},(a,op)=>post(path(p,'fee-plan'),{expected_revision:plan?.revision??0,value:{fee_type:a.type.value,currency:a.currency.value,scale:Number(a.scale.value),services_minor:a.services.value,consultants_minor:a.consultants.value,direct_minor:a.direct.value,source:a.source.value,reason:a.reason.value}},op))}
 // Inline phase finance editor: preserve the existing atomic fee+budget API.
 // Phase name and date editing belongs to the canonical schedule editor.
 function phaseEditor(p,x,ph,row,onFinish){
  const plan=x.plan,b=ph.budget??{},validTypes=plan.fee_type==='hybrid'?[['fixed',t.fixed],['hourly',t.hourly]]:[[plan.fee_type,t[plan.fee_type]]];
  const form=el('form',null,'mono-phase-inline-form'),fields=el('div',null,'mono-phase-inline-fields'),heading=el('div',null,'mono-phase-inline-heading'),footer=el('div',null,'mono-phase-inline-footer'),err=el('p');
  form.setAttribute('aria-label',t.editPhase+' / '+ph.name);err.setAttribute('role','alert');
  heading.append(el('h3',ph.name),el('small',[ph.forecast_start,ph.forecast_finish].filter(Boolean).join(' / ')));
  const type=fText(fields,'phaseType',ph.phase_type??'',100),linked=field(fields,t.linkedPhase,select([['',t.none],...x.phases.filter(y=>y.id!==ph.id).map(y=>[y.id,y.name])],ph.linked_phase_id??''));
  const feeGroup=el('fieldset',null,'mono-phase-fee-choice');feeGroup.append(el('legend',t.feeType));let feeType=validTypes.some(([k])=>k===ph.fee_type)?ph.fee_type:validTypes[0][0];
  for(const [key,name] of validTypes){const radio=input('radio');radio.name='phase-fee-'+ph.id;radio.value=key;radio.checked=key===feeType;radio.addEventListener('change',()=>{if(radio.checked)feeType=key});const label=el('label');label.append(radio,el('span',name));feeGroup.append(label)}fields.append(feeGroup);
  const amount=fMoney(fields,'budget',b.budget_minor),preview=el('output',null,'mono-phase-percent');preview.setAttribute('aria-live','polite');
  const percentage=el('div',null,'mono-phase-percent-field');percentage.append(el('span',t.percent),preview);fields.append(percentage);
  const rate=fMoney(fields,'rate',b.bill_rate_minor,false),cost=fMoney(fields,'cost',b.cost_rate_minor,false),source=fText(fields,'source',b.source??plan.source,240),reason=fReason(fields);
  const update=()=>{preview.textContent=/^(0|[1-9][0-9]{0,29})$/.test(amount.value)?pct(amount.value,plan.services_minor):t.unknown};
  let busy=false,operation=crypto.randomUUID();const save=el('button',t.save),cancel=button(t.cancel,()=>{if(!busy){form.remove();onFinish(true)}});save.type='submit';
  footer.append(err,cancel,save);form.append(heading,fields,footer);row.append(form);row.dataset.editing='true';update();
  form.addEventListener('input',()=>{if(!busy){operation=crypto.randomUUID();err.textContent='';update()}});
  form.addEventListener('keydown',e=>{if(e.key==='Escape'&&!busy){e.preventDefault();e.stopPropagation();cancel.click()}});
  form.onsubmit=async e=>{e.preventDefault();if(busy||!isValid()||!form.isConnected)return;busy=true;const controls=[...form.querySelectorAll('input,select,button')];controls.forEach(n=>n.disabled=true);err.textContent=t.loading;
   try{
    await post(path(p,'phases/'+ph.id),{expected_revision:Number(ph.fee_revision??0),expected_budget_revision:Number(ph.budget_revision??0),value:{phase_type:type.value,fee_type:feeType,linked_phase_id:linked.value||null,budget_minor:amount.value,bill_rate_minor:nullable(rate.value),cost_rate_minor:nullable(cost.value),source:source.value,reason:reason.value}},operation);
    if(isValid()&&form.isConnected){form.remove();onFinish(false);refresh()}
   }catch{if(isValid()&&form.isConnected){err.textContent=t.invalid;controls.forEach(n=>n.disabled=false)}}finally{busy=false}
  };
  type.focus();return form
 }
 function teamLabels(){
  const all={en:{show:'Show assigned team',hide:'Hide assigned team',person:'Team member',role:'Role & billing rate',hours:'Hours',percent:'Percent',budget:'Budget',asOf:'Rate basis date',load:'Review rates',add:'Assign team member',remove:'Remove',planned:'Planned team allocation only; not dated staffing, approved timesheets or payroll.',stale:'Phase budget changed. Review and save a new allocation; previous values remain historical.',unknownRate:'No compatible positive rate',none:'No team allocation',left:'Unallocated phase fee',edit:'Edit team allocation',apply:'Save team allocation',reason:'Reason',mode:'Input basis',hoursMode:'Hours',percentMode:'Percent',failed:'Unable to load or save team allocation. Check permission, rate, budget and revision.'},
   ko:{show:'배정 팀원 보기',hide:'배정 팀원 접기',person:'팀원',role:'직급 / 청구 단가',hours:'공수 (h)',percent:'배분율',budget:'예산',asOf:'단가 기준일',load:'단가 조회',add:'팀원 배정',remove:'제외',planned:'팀원별 계획 예산입니다. 실제 일정별 배치·승인 공수·급여가 아닙니다.',stale:'단계 예산이 변경되었습니다. 재검토 후 저장하세요.',unknownRate:'호환 단가 없음',none:'팀 배분 없음',left:'미배분 단계 예산',edit:'팀 배분 수정',apply:'팀 배분 저장',reason:'변경 사유',mode:'입력 기준',hoursMode:'공수',percentMode:'배분율',failed:'저장 실패: 권한, 단가, 예산, 버전을 확인하세요.'},
   vi:{show:'Hiện nhóm đã phân bổ',hide:'Ẩn nhóm',person:'Thành viên',role:'Vai trò / đơn giá',hours:'Giờ',percent:'Tỷ lệ',budget:'Ngân sách',asOf:'Ngày đơn giá',load:'Xem đơn giá',add:'Phân bổ thành viên',remove:'Bỏ',planned:'Phân bổ dự kiến, không phải giờ thực tế hay lương.',stale:'Ngân sách đã đổi. Xem lại và lưu.',unknownRate:'Chưa có đơn giá phù hợp',none:'Chưa phân bổ',left:'Phí chưa phân bổ',edit:'Sửa phân bổ',apply:'Lưu phân bổ',reason:'Lý do',mode:'Căn cứ',hoursMode:'Giờ',percentMode:'Tỷ lệ',failed:'Không thể tải/lưu; kiểm tra quyền, đơn giá, ngân sách và phiên bản.'}};return all[locale]??all.en
 }
 function teamCopy(p,ph,phases){
  const l=teamLabels(),c=({en:{title:'Copy team allocation to phase',target:'Destination phase',basis:'Copy basis',preview:'Preview copy',confirm:'Replace existing destination allocation',notice:'Review the recalculated destination amounts. No dated staffing is created.',saved:'Save copied allocation',hours:'Preserve planned hours',share:'Preserve budget percentages'},ko:{title:'팀 배분을 다른 단계로 복사',target:'대상 단계',basis:'복사 기준',preview:'복사 미리보기',confirm:'대상 단계의 기존 배분을 대체',notice:'대상 예산으로 재계산된 금액을 검토하세요. 일자별 인력 예약은 생성하지 않습니다.',saved:'복사 배분 저장',hours:'계획 공수 유지',share:'예산 배분율 유지'},vi:{title:'Sao chép phân bổ nhóm sang giai đoạn',target:'Giai đoạn đích',basis:'Căn cứ sao chép',preview:'Xem trước',confirm:'Thay thế phân bổ hiện có',notice:'Kiểm tra số tiền được tính lại. Không tạo lịch nhân lực.',saved:'Lưu phân bổ sao chép',hours:'Giữ giờ dự kiến',share:'Giữ tỷ lệ ngân sách'}})[locale]??null;
  if(!c||!isValid())return;
  const d=el('dialog',null,'mono-master-dialog mono-team-copy-dialog'),form=el('form'),fields=el('div',null,'mono-master-fields'),out=el('div'),err=el('p');err.setAttribute('role','alert');
  const target=field(fields,c.target,select(phases.filter(x=>x.id!==ph.id&&x.budget).map(x=>[x.id,x.name])),true),mode=field(fields,c.basis,select([['minutes',c.hours],['basis_points',c.share]])),date=field(fields,l.asOf,input('date',localDate),true),why=field(fields,l.reason,input('text','',500),true),replace=field(fields,c.confirm,input('checkbox',false));
  replace.parentElement.hidden=true;replace.disabled=true;
  let request=0,preview=null,busy=false,op=crypto.randomUUID();const see=button(c.preview,()=>void read()),save=el('button',c.saved),cancel=button(t.cancel,()=>{if(!busy)closeDialog()});
  save.type='submit';save.disabled=true;
  function reset(){request++;preview=null;replace.checked=false;replace.disabled=true;replace.parentElement.hidden=true;save.disabled=true;out.replaceChildren();err.textContent='';op=crypto.randomUUID()}
  for(const e of [target,mode,date])e.addEventListener('change',reset);
  replace.onchange=()=>{save.disabled=!preview||preview.target_revision>0&&!replace.checked};
  async function read(){
   reset();if(!target.value||!date.value||busy)return;const n=request;see.disabled=true;err.textContent=t.loading;
   try{const q=new URLSearchParams({sourcePhase:ph.id,asOf:date.value,mode:mode.value}),v=await api('GET',path(p,'team-copy/'+target.value)+'?'+q);
    if(!d.open||!isValid()||n!==request)return;preview=v;
    out.append(el('h4',v.source_phase_name+' → '+v.target_phase_name),el('p',c.notice));
    table(out,[l.person,l.role,l.hours,l.percent,l.budget],v.items.map(r=>[r.name,r.role_name+' / '+money(r.billing_minor,r.scale,r.currency),(r.planned_minutes/60).toFixed(2),pct(r.budget_minor,v.target_budget_minor),money(r.budget_minor,r.scale,r.currency)]));
    out.append(el('p',l.left+': '+money(v.remaining_minor,v.scale,v.currency)));replace.parentElement.hidden=v.target_revision===0;replace.disabled=v.target_revision===0;save.disabled=v.target_revision>0;err.textContent=''
   }catch{if(d.open&&n===request)err.textContent=l.failed}finally{if(d.open)see.disabled=false}
  }
  form.onsubmit=async e=>{e.preventDefault();if(!preview||busy||!isValid()||save.disabled)return;busy=true;const controls=[...form.querySelectorAll('input,select,button')],states=controls.map(n=>n.disabled);controls.forEach(n=>n.disabled=true);err.textContent=t.loading;
   try{await post(path(p,'team-copy/'+preview.target_phase_id),{source_phase_id:ph.id,rate_as_of:preview.rate_as_of,mode:preview.mode,preview_hash:preview.preview_hash,confirm_replace:replace.checked,reason:why.value},op);if(d.open&&isValid()){closeDialog();refresh()}}catch{if(d.open){controls.forEach((n,i)=>n.disabled=states[i]);err.textContent=l.failed}}finally{busy=false}
  };
  why.addEventListener('input',()=>{if(!busy)op=crypto.randomUUID()});replace.addEventListener('change',()=>{if(!busy)op=crypto.randomUUID()});
  const footer=el('div',null,'execution-actions');footer.append(err,cancel,see,save);form.append(el('h3',c.title),el('p',ph.name),fields,out,footer);d.append(form);d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)closeDialog()});openDialog(d)
 }
 function assignedTeam(p,ph,row,phases){
  const l=teamLabels(),box=el('div',null,'mono-assigned-team'),link=button(l.show,()=>{const visible=box.hidden;box.hidden=!visible;link.setAttribute('aria-expanded',String(visible));link.textContent=visible?l.hide:l.show;if(visible)void load()});
  link.className='mono-team-toggle';link.setAttribute('aria-expanded','false');box.hidden=true;
  const date=input('date',localDate);date.setAttribute('aria-label',l.asOf);let generation=0,current=null,editing=false;
  const header=el('div',null,'mono-team-toolbar'),status=el('p'),out=el('div');status.setAttribute('role','status');
  header.append(el('span',l.asOf),date,button(l.load,()=>{if(!editing)void load()}));box.append(el('p',l.planned,'rea-help'),header,status,out);
  const endpoint=path(p,'team-plan/'+ph.id);
  const shownHours=n=>Number(n/60).toFixed(2),shownPercent=(minor,budget)=>pct(minor,budget);
  async function load(){
   const seq=++generation;editing=false;date.disabled=false;out.replaceChildren();status.textContent=t.loading;
   try{const data=await api('GET',endpoint+'?asOf='+encodeURIComponent(date.value));if(!isValid()||seq!==generation||box.hidden)return;current=data;status.textContent=data.stale?l.stale:'';renderSaved(data)}
   catch{if(isValid()&&seq===generation)status.textContent=l.failed}
  }
  function renderSaved(data){
   const saved=data.plan?.items??[],sum=saved.reduce((n,r)=>n+BigInt(r.budget_minor),0n);
   out.replaceChildren();
   if(saved.length)table(out,[l.person,l.role,l.hours,l.percent,l.budget],saved.map(r=>[r.name,r.role_name+' / '+money(r.billing_minor,r.scale,r.currency),shownHours(r.planned_minutes),data.stale?'—':shownPercent(r.budget_minor,data.budget.budget_minor),money(r.budget_minor,r.scale,r.currency)]));
   else out.append(el('p',l.none));
   if(!data.stale)out.append(el('p',l.left+': '+money((BigInt(data.budget.budget_minor)-sum).toString(),data.budget.scale,data.budget.currency)));
   if(data.plan)out.append(el('small',l.asOf+': '+data.plan.rate_as_of));
   if(data.can_write){out.append(button(l.edit,()=>edit(data)));if(saved.length&&!data.stale&&phases.some(x=>x.id!==ph.id&&x.budget))out.append(button(({ko:'팀 배분을 다른 단계로 복사',vi:'Sao chép phân bổ nhóm sang giai đoạn'})[locale]??'Copy team allocation to phase',()=>teamCopy(p,ph,phases)))}
  }
  function edit(data){
   if(!isValid()||editing)return;editing=true;out.replaceChildren();date.disabled=true;
   const candidates=new Map(data.candidates.map(r=>[r.person_id,r])),draft=new Map((data.plan?.items??[]).map(r=>[r.person_id,{mode:r.mode,amount:r.amount}]));
   const form=el('form',null,'mono-team-form'),grid=el('div',null,'mono-team-rows'),total=el('p',null,'mono-team-total'),error=el('p');error.setAttribute('role','alert');
   const add=select([['',l.add]]);add.setAttribute('aria-label',l.add);const reason=field(form,l.reason,input('text','',500),true),footer=el('div',null,'execution-actions'),save=el('button',l.apply),cancel=button(t.cancel,()=>{if(busy)return;editing=false;date.disabled=false;renderSaved(data)});
   save.type='submit';footer.append(error,cancel,save);form.prepend(grid,add,total);form.append(footer);out.append(form);
   let busy=false,operation=crypto.randomUUID(),lastPayload=null;
   const formatAmount=(r)=>r.mode==='minutes'?String(r.amount/60):String(r.amount/100);
   function calculate(id,r){
    const c=candidates.get(id);if(!c?.eligible||!Number.isSafeInteger(r.amount)||r.amount<=0||r.mode==='minutes'&&r.amount>6000000||r.mode==='basis_points'&&r.amount>10000)return null;
    const rate=BigInt(c.billing_minor),budget=BigInt(data.budget.budget_minor),n=BigInt(r.amount),fee=r.mode==='minutes'?(rate*n+30n)/60n:(budget*n+5000n)/10000n;
    const minutes=r.mode==='minutes'?n:(fee*60n+rate/2n)/rate;
    if(minutes>6000000n)return null;
    return {fee,minutes:Number(minutes)}
   }
   const views=new Map();
   function update(){let sum=0n,valid=true;for(const [id,r] of draft){const x=calculate(id,r),v=views.get(id);if(!x)valid=false;else sum+=x.fee;if(v){v.amount.textContent=x?money(x.fee.toString(),data.budget.scale,data.budget.currency):t.unknown;v.computed.textContent=x?(r.mode==='minutes'?shownPercent(x.fee.toString(),data.budget.budget_minor):shownHours(x.minutes)+' h'):t.unknown}}
    const remainder=BigInt(data.budget.budget_minor)-sum;total.textContent=l.left+': '+(remainder>=0n?money(remainder.toString(),data.budget.scale,data.budget.currency):t.invalid);save.disabled=busy||!valid||remainder<0n;error.textContent=''
   }
   function draw(){grid.replaceChildren();views.clear();add.replaceChildren();const placeholder=el('option',l.add);placeholder.value='';add.append(placeholder);for(const c of candidates.values()){if(draft.has(c.person_id))continue;const o=el('option',c.name+(c.eligible?'':' / '+l.unknownRate));o.value=c.person_id;o.disabled=!c.eligible;add.append(o)}
    for(const [id,r] of draft){const c=candidates.get(id),previous=data.plan?.items?.find(x=>x.person_id===id),line=el('div',null,'mono-team-row'),name=el('div'),mode=select([['minutes',l.hoursMode],['basis_points',l.percentMode]],r.mode),number=input('number',formatAmount(r)),computed=el('span'),amount=el('strong'),remove=button(l.remove,()=>{draft.delete(id);draw()});
     name.append(el('strong',c?.name??previous?.name??id),el('small',c?.eligible?c.role_name+' / '+money(c.billing_minor,c.scale,c.currency):l.unknownRate));
     mode.setAttribute('aria-label',l.mode+' / '+(c?.name??id));number.setAttribute('aria-label',l.hours+' / '+l.percent+' / '+(c?.name??id));number.min='0';number.step='any';number.required=true;
     number.oninput=()=>{const n=Number(number.value);r.amount=number.value.trim()===''||!Number.isFinite(n)?NaN:Math.round(n*(r.mode==='minutes'?60:100));update()};mode.onchange=()=>{const x=calculate(id,r);r.mode=mode.value;r.amount=x?(r.mode==='minutes'?x.minutes:Number(BigInt(data.budget.budget_minor)>0n?x.fee*10000n/BigInt(data.budget.budget_minor):0n)):0;number.value=formatAmount(r);update()};
     line.append(name,mode,number,computed,amount,remove);grid.append(line);views.set(id,{computed,amount})
    }update()
   }
   add.onchange=()=>{if(candidates.get(add.value)?.eligible){draft.set(add.value,{mode:'minutes',amount:60});draw()}};
   form.oninput=()=>{if(!busy)error.textContent=''};
   form.onsubmit=async e=>{e.preventDefault();if(busy||save.disabled||!isValid())return;
    const items=[...draft].map(([id,r])=>{const c=candidates.get(id);return {person_id:id,mode:r.mode,amount:r.amount,expected_rate_minor:c.billing_minor,expected_rate_effective_from:c.rate_effective_from,expected_assignment_effective_from:c.assignment_effective_from,expected_role_id:c.role_id}});
    const payload={expected_revision:data.plan?.revision??0,expected_budget_revision:data.budget_revision,rate_as_of:data.rate_as_of,items,reason:reason.value},serialized=JSON.stringify(payload);if(serialized!==lastPayload){operation=crypto.randomUUID();lastPayload=serialized}busy=true;const controls=[...form.querySelectorAll('input,select,button')];controls.forEach(x=>x.disabled=true);error.textContent=t.loading;
    try{await post(endpoint,payload,operation);if(isValid()&&form.isConnected){date.disabled=false;await load()}}
    catch{if(isValid()&&form.isConnected){controls.forEach(x=>x.disabled=false);error.textContent=l.failed}}finally{busy=false}
   };draw()
  }
  queueMicrotask(()=>{if(isValid()&&row.isConnected)row.append(box)});return link
 }
 async function feePlan(parent,p){
  const orderPath='/api/projects/'+encodeURIComponent(p.id)+'/execution/phases/order';
  const [x,order]=await Promise.all([api('GET',path(p,'fee-plan')),api('GET',orderPath).catch(()=>null)]);if(!isValid())return false;
  if(order){const ranks=new Map(order.phase_ids.map((id,i)=>[id,i]));x.phases.sort((a,b)=>(ranks.get(a.id)??999)-(ranks.get(b.id)??999))}
  const workflow=({en:{up:'Move phase up',down:'Move phase down',move:'Reorder phases',retire:'Retire unused phase',warning:'Only a planned phase without any dependent or historical records can be retired. The phase identity and audit history are retained.'},ko:{up:'단계 위로 이동',down:'단계 아래로 이동',move:'단계 순서 변경',retire:'미사용 단계 제외',warning:'참조 기록이 없는 계획 단계만 제외할 수 있습니다. 단계 식별자와 변경 이력은 보존됩니다.'},vi:{up:'Di chuyển giai đoạn lên',down:'Di chuyển giai đoạn xuống',move:'Đổi thứ tự giai đoạn',retire:'Ngừng giai đoạn chưa dùng',warning:'Chỉ ngừng giai đoạn dự kiến không có hồ sơ liên quan. Giữ định danh và lịch sử.'}})[locale];
  const reorder=(from,to)=>{
   if(activeEditor||!order?.can_write||from===to||!order.phase_ids.includes(from)||!order.phase_ids.includes(to))return;
   const ids=order.phase_ids.slice(),i=ids.indexOf(from),j=ids.indexOf(to);ids.splice(i,1);ids.splice(j,0,from);
   dialog(workflow.move,f=>{f.append(el('p',ids.map(id=>x.phases.find(y=>y.id===id)?.name??id).join(' → ')));return {reason:fReason(f)}},(v,op)=>post(orderPath,{expected_revision:order.revision,phase_ids:ids,reason:v.reason.value},op))
  };
  const retire=ph=>{if(activeEditor||!order?.can_write)return;dialog(workflow.retire,f=>{f.append(el('p',ph.name),el('p',workflow.warning));return {reason:fReason(f)}},(v,op)=>post('/api/projects/'+encodeURIComponent(p.id)+'/execution/phases/'+ph.id+'/retire',{expected_revision:Number(ph.phase_revision),reason:v.reason.value},op))};const plan=x.plan,g=section(parent,t.feePlan);g.box.append(el('p',t.planNotice));const editPlan=x.can_write?button(t.editFee,()=>feeEditor(p,x)):null;if(editPlan)g.header.append(editPlan);if(!plan){g.box.append(el('p',t.noPlan));return false}
  const m=v=>money(v,plan.scale,plan.currency),tabs=el('div',null,'mono-fee-tabs'),content=el('div'),choices=[['services',t.services],['consultants',t.consultants],['direct',t.direct]],names=new Map(x.phases.map(r=>[r.id,r.name]));
  const label=({en:{phases:'Phases',addPhase:'Add or edit phases',staff:'Project staffing',noPhase:'Set up the project phases first.',allowance:'Project-level planned allowance. Detailed allocation by consultant or expense is not available yet.',total:'Total project fees',allocated:'Allocated'},ko:{phases:'수행 단계',addPhase:'수행 단계 등록·수정',staff:'프로젝트 인력 배치',noPhase:'먼저 수행 단계를 설정하세요.',allowance:'프로젝트 전체 계획액입니다. 협력사별 또는 직접비 항목별 배분은 아직 지원하지 않습니다.',total:'총 프로젝트 용역비',allocated:'배분율'},vi:{phases:'Giai đoạn',addPhase:'Thêm / sửa giai đoạn',staff:'Nhân lực dự án',noPhase:'Thiết lập giai đoạn trước.',allowance:'Dự kiến toàn dự án. Chưa hỗ trợ phân bổ chi tiết theo tư vấn hoặc chi phí.',total:'Tổng phí dự án',allocated:'Tỷ lệ phân bổ'}})[locale]??{phases:'Phases',addPhase:'Add or edit phases',staff:'Project staffing',noPhase:'Set up the project phases first.',allowance:'Project-level planned allowance only.',total:'Total project fees',allocated:'Allocated'};
  g.box.append(tabs,content);tabs.setAttribute('role','group');tabs.setAttribute('aria-label',t.feePlan);
  const buttons=new Map(),editButtons=[];let activeEditor=null;
  for(const [key,title] of choices){const b=button(title,()=>show(key));buttons.set(key,b);tabs.append(b)}
  function show(key){if(!isValid()||activeEditor)return;editButtons.length=0;for(const [k,b] of buttons)b.setAttribute('aria-pressed',String(k===key));content.replaceChildren();
   const cards=el('div',null,'mono-management-cards mono-fee-plan-cards');
   const values=key==='services'?[[label.total,m(x.totals.total_planned_minor)],[t.services,m(plan.services_minor)],[t.unallocated,m(x.totals.unallocated_minor)],[label.allocated,pct(x.totals.allocated_minor,plan.services_minor)]]:key==='consultants'?[[label.total,m(x.totals.total_planned_minor)],[t.consultants,m(plan.consultants_minor)]]:[[label.total,m(x.totals.total_planned_minor)],[t.direct,m(plan.direct_minor)]];
   for(const [title,value] of values){const card=el('div');card.append(el('strong',value),el('small',title));cards.append(card)}content.append(cards);
   if(key!=='services'){content.append(el('p',label.allowance));return}
   const planner=el('div',null,'mono-budget-planner'),left=el('aside',null,'mono-budget-phase-index'),right=el('div',null,'mono-budget-phase-list');left.append(el('h3',label.phases+' ('+x.phases.length+')'));if(p.role==='manager'&&!p.archived_at&&typeof addPhase==='function')left.append(button(label.addPhase,addPhase));else if(p.role==='manager'&&!p.archived_at&&typeof openProject==='function')left.append(button(label.addPhase,()=>openProject(p.id,'plan')));
   if(!x.phases.length)right.append(el('p',label.noPhase));
   const anchors=new Map();let dragPhase=null;
   const selectPhase=id=>{for(const [k,a] of anchors)a.setAttribute('aria-current',k===id?'true':'false');const row=document.getElementById('mono-phase-'+id);if(row){row.scrollIntoView({block:'nearest'});row.focus({preventScroll:true})}};
   for(const ph of x.phases){const anchor=button(ph.name,()=>selectPhase(ph.id));anchor.setAttribute('aria-controls','mono-phase-'+ph.id);anchor.setAttribute('aria-current','false');anchors.set(ph.id,anchor);
    if(order?.can_write){const item=el('div',null,'mono-phase-index-row'),i=order.phase_ids.indexOf(ph.id),up=button('↑',()=>reorder(ph.id,order.phase_ids[i-1])),down=button('↓',()=>reorder(ph.id,order.phase_ids[i+1]));
     up.setAttribute('aria-label',workflow.up+' '+ph.name);down.setAttribute('aria-label',workflow.down+' '+ph.name);up.disabled=i<=0;down.disabled=i<0||i===order.phase_ids.length-1;item.append(anchor,up,down);
     anchor.draggable=true;anchor.ondragstart=e=>{if(activeEditor){e.preventDefault();return}dragPhase=ph.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',ph.id)};
     anchor.ondragend=()=>{dragPhase=null;for(const r of left.querySelectorAll('.mono-phase-index-row'))delete r.dataset.dropAllowed};
     item.ondragover=e=>{if(dragPhase&&dragPhase!==ph.id&&!activeEditor){e.preventDefault();item.dataset.dropAllowed='true'}};
     item.ondragleave=e=>{if(!item.contains(e.relatedTarget))delete item.dataset.dropAllowed};
     item.ondrop=e=>{e.preventDefault();const id=dragPhase;dragPhase=null;delete item.dataset.dropAllowed;if(id)reorder(id,ph.id)};left.append(item)
    }else left.append(anchor);
    const row=el('article',null,'mono-budget-phase'),body=el('div'),amount=el('div',null,'mono-budget-amount'),head=el('div',null,'mono-budget-phase-name'),badge=el('span',(ph.phase_type??ph.name).split(/\s+/).map(w=>w[0]??'').join('').slice(0,3).toUpperCase(),'mono-project-code');row.id='mono-phase-'+ph.id;row.tabIndex=-1;row.setAttribute('aria-label',ph.name);head.append(badge,el('strong',ph.name));
    body.append(head,el('small',[ph.forecast_start,ph.forecast_finish].filter(Boolean).join(' / ')+' · '+txt(ph.fee_type)+(ph.linked_phase_id?' · '+t.linkedPhase+': '+(names.get(ph.linked_phase_id)??t.unknown):'')));
    if(p.role==='manager'&&!p.archived_at&&typeof openProject==='function')body.append(button(label.staff,()=>openProject(p.id,'reservations')));
    if(p.role==='manager'&&!p.archived_at&&typeof openProject==='function'){const planButton=button(locale==='ko'?'단계 일정 수정':locale==='vi'?'Sửa lịch giai đoạn':'Edit phase schedule',()=>{if(activeEditor)return;if(typeof editPhase==='function')editPhase(ph);else openProject(p.id,'plan')});planButton.className='mono-phase-schedule-link';body.append(planButton)}
    if(ph.budget)body.append(assignedTeam(p,ph,row,x.phases));
    if(order?.can_write&&ph.state==='planned'&&!ph.budget&&!ph.fee_revision){const remove=button(workflow.retire,()=>retire(ph));remove.className='mono-phase-retire';body.append(remove)}
    amount.append(el('strong',m(ph.budget?.budget_minor)),el('small',pct(ph.budget?.budget_minor,plan.services_minor)));row.append(body,amount);
    if(x.can_write){const edit=button(t.editPhase,()=>{
      if(activeEditor||!isValid())return;
      const disable=v=>{for(const b of buttons.values())b.disabled=v;for(const b of editButtons)b.disabled=v;for(const b of content.querySelectorAll('.mono-phase-schedule-link,.mono-phase-retire,.mono-budget-phase-index button')){if(v){b.dataset.beforeInline=String(b.disabled);b.disabled=true}else if('beforeInline'in b.dataset){b.disabled=b.dataset.beforeInline==='true';delete b.dataset.beforeInline}}if(editPlan)editPlan.disabled=v};
      disable(true);activeEditor=phaseEditor(p,x,ph,row,restore=>{activeEditor=null;delete row.dataset.editing;disable(false);if(restore)edit.focus()})
     });editButtons.push(edit);row.append(edit)}right.append(row)
   }planner.append(left,right);content.append(planner);
  }show('services');return true

 }
 return {directory,roles,linked,feePlan}
}
