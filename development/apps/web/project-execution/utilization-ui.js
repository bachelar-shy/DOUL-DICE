// Month chart using the independent, scoped approved-work report.
const copy={
 en:{month:'Start month',monthBasis:'Selected month (YYYY-MM)',period:'Months',range:'Apply period',loading:'Loading…',error:'Unavailable or changed. Refresh and review.',approved:'Approved project hours',billable:'Billable-classified hours',nonbillable:'Non-billable-classified hours',unknown:'Unclassified hours',util:'Approved hours / available',share:'Declared billable share',available:'Available hours',coverage:'Declared days',monthLabel:'Month',none:'Unknown',scope:'My approved records in active projects I can access. Project classifications are current declarations, not past invoicing or contractual billing. Utilization requires a complete calendar-month capacity declaration. Missing declarations are unknown, not zero.',plot:'Monthly approved hours and utilization',point:'Month detail',hours:'Hours',percent:'Rate',noData:'No recorded approved hours'},
 ko:{month:'시작 월',monthBasis:'선택한 월 (YYYY-MM)',period:'개월 수',range:'기간 적용',loading:'조회 중…',error:'접근 불가 또는 변경됨. 새로고침 후 확인하세요.',approved:'승인 프로젝트 공수',billable:'청구 분류 공수',nonbillable:'비청구 분류 공수',unknown:'미분류 공수',util:'승인 공수 / 가용시간',share:'청구 분류 비중',available:'가용시간',coverage:'선언 일수',monthLabel:'월',none:'미확인',scope:'본인이 접근 가능한 활성 프로젝트의 승인 기록입니다. 현재 프로젝트 청구 분류이며 과거 청구 또는 계약 확정 사실이 아닙니다. 활용률은 해당 달의 가용시간이 모두 선언되어야 계산됩니다. 미등록은 0이 아닙니다.',plot:'월별 승인 공수 및 활용률',point:'월별 상세',hours:'시간',percent:'비율',noData:'승인 공수 기록 없음'},
 vi:{month:'Tháng bắt đầu',monthBasis:'Tháng đã chọn (YYYY-MM)',period:'Số tháng',range:'Áp dụng kỳ',loading:'Đang tải…',error:'Không truy cập được hoặc đã thay đổi.',approved:'Giờ dự án đã duyệt',billable:'Giờ phân loại tính phí',nonbillable:'Giờ phân loại không tính phí',unknown:'Giờ chưa phân loại',util:'Giờ đã duyệt / giờ khả dụng',share:'Tỷ trọng phân loại tính phí',available:'Giờ khả dụng',coverage:'Ngày đã khai báo',monthLabel:'Tháng',none:'Chưa rõ',scope:'Chỉ giờ của tôi đã duyệt trong dự án đang hoạt động và được phép truy cập. Phân loại hiện tại không xác nhận hóa đơn hay hợp đồng trước đây. Tỷ lệ cần khai báo đầy đủ công suất cả tháng; dữ liệu thiếu không phải là 0.',plot:'Giờ đã duyệt và tỷ lệ theo tháng',point:'Chi tiết tháng',hours:'Giờ',percent:'Tỷ lệ',noData:'Chưa có giờ đã duyệt'}
};
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);return n};
const monthShift=(s,shift)=>{const [y,m]=s.split('-').map(Number),n=y*12+m-1+shift;return String(Math.floor(n/12)).padStart(4,'0')+'-'+String(n%12+1).padStart(2,'0')};
export async function drawMonthlyUtilization(parent,{api,path,locale,localDate,state,table,isValid}){
 const l=copy[locale]??copy.en,controls=el('form'),month=el('input'),count=el('select'),submit=el('button',l.range),status=el('p'),content=el('div');content.className='mono-util-content';
 controls.className='mono-util-period';month.type='month';month.min='1900-01';month.max='9998-12';month.required=true;month.value=state.utilMonth??monthShift(localDate.slice(0,7),-5);month.setAttribute('aria-label',l.month);
 const monthBasis=el('small',l.monthBasis+': '+month.value);monthBasis.className='mono-util-month-basis';
 count.setAttribute('aria-label',l.period);for(let n=1;n<=12;n++){const o=el('option',n);o.value=String(n);count.append(o)}count.value=String(state.utilCount??6);
 for(const [label,input] of [[l.month,month],[l.period,count]]){const wrap=el('label');wrap.append(el('span',label),input);if(input===month)wrap.append(monthBasis);controls.append(wrap)}
 const presetLabels=({en:{range:'Period preset',custom:'Custom period',three:'Last 3 completed months',six:'Last 6 completed months',twelve:'Last 12 completed months'},ko:{range:'기간 선택',custom:'직접 지정',three:'최근 완료 3개월',six:'최근 완료 6개월',twelve:'최근 완료 12개월'},vi:{range:'Kỳ báo cáo',custom:'Tùy chọn',three:'3 tháng đã hoàn tất',six:'6 tháng đã hoàn tất',twelve:'12 tháng đã hoàn tất'}})[locale]??{range:'Period preset',custom:'Custom period',three:'Last 3 completed months',six:'Last 6 completed months',twelve:'Last 12 completed months'};
 const preset=el('select');preset.setAttribute('aria-label',presetLabels.range);
 for(const [value,label] of [['custom',presetLabels.custom],['3',presetLabels.three],['6',presetLabels.six],['12',presetLabels.twelve]]){const option=el('option',label);option.value=value;preset.append(option)}
 if(['custom','3','6','12'].includes(state.utilPreset))preset.value=state.utilPreset;
 const presetWrap=el('label');presetWrap.append(el('span',presetLabels.range),preset);controls.prepend(presetWrap);
 preset.onchange=()=>{state.utilPreset=preset.value;if(preset.value==='custom')return;count.value=preset.value;month.value=monthShift(localDate.slice(0,7),-Number(preset.value));monthBasis.textContent=l.monthBasis+': '+month.value;void load()};
 month.oninput=()=>{
  monthBasis.textContent=l.monthBasis+': '+month.value;
  preset.value='custom';
  state.utilPreset='custom';
  clearReport();
 };
 count.onchange=()=>{preset.value='custom';state.utilPreset='custom';clearReport()};
 const group=({en:{label:'Workforce scope',own:'My hours',granted:'Authorized workforce',note:'Only people with explicit workforce grants are included. Other employees’ billing classifications are not disclosed. Coverage counts person-days.',people:'Authorized people'},ko:{label:'조회 범위',own:'내 공수',granted:'권한 부여 인력',note:'명시적으로 조회 권한을 받은 직원만 집계합니다. 다른 직원의 청구 분류는 공개하지 않습니다. 가용시간 등록률은 인일 기준입니다.',people:'조회 가능 인원'},vi:{label:'Phạm vi nhân lực',own:'Giờ của tôi',granted:'Nhân lực được cấp quyền',note:'Chỉ tổng hợp người được cấp quyền rõ ràng. Không công bố phân loại tính phí của người khác. Phạm vi tính theo ngày-người.',people:'Số người được cấp quyền'}})[locale]??{label:'Workforce scope',own:'My hours',granted:'Authorized workforce',note:'Only explicitly granted people. Others’ billing classifications are not disclosed.',people:'Authorized people'};
 const scope=el('select');scope.setAttribute('aria-label',group.label);for(const [key,text] of [['own',group.own],['granted',group.granted],['organization',locale==='ko'?'전체 조직 (전원 조회 권한 필요)':locale==='vi'?'Toàn tổ chức (cần đủ quyền)':'Organization (all grants required)']]){const o=el('option',text);o.value=key;scope.append(o)}scope.value=state.utilScope??'own';
 const sw=el('label');sw.append(el('span',group.label),scope);controls.prepend(sw);
 const scopeNote=el('p',l.scope);scopeNote.className='rea-help';scope.onchange=()=>void load();
 submit.type='submit';controls.append(submit);status.setAttribute('role','status');status.className='rea-help';parent.append(controls,scopeNote,status,content);let serial=0;
 const h=n=>n==null?l.none:new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n/60),pct=n=>n==null?l.none:new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n)+'%';
 const fmt=(r)=>[r.month,h(r.approved_minutes),h(r.billable_minutes),h(r.nonbillable_minutes),h(r.unknown_minutes),h(r.available_minutes),r.coverage_days+'/'+r.calendar_days,pct(r.approved_utilization_percent),pct(r.declared_billable_share_percent)];
 function paint(data){
  content.replaceChildren();const cards=el('div');cards.className='mono-util-kpis';
  const totals=data.totals;for(const [key,label,value] of [['util',l.util,pct(totals.approved_utilization_percent)],['approved',l.approved,h(totals.approved_minutes)],['billable',l.billable,h(totals.billable_minutes)],['nonbillable',l.nonbillable,h(totals.nonbillable_minutes)],['unknown',l.unknown,h(totals.unknown_minutes)],['coverage',l.coverage,totals.coverage_days+'/'+totals.calendar_days]]){const k=el('div');k.dataset.metric=key;k.append(el('strong',value),el('small',label));cards.append(k)}
  content.append(cards);
  const logged=data.personal_logged;
  if(scope.value==='own'&&logged?.basis==='own_nonvoid_active_current_project_flags'){
   const labels=({
    ko:['개인 기록 기준 청구 가동률','총 기록 시간','청구 가능 시간','비청구 시간','판정 보류 시간','기간 합계','활성 프로젝트의 본인 기록 중 취소를 제외한 초안·제출·반려·승인 시간을 집계합니다. 청구 가능 시간을 휴가 제외 후 기록 시간으로 나눕니다. 휴가로 명시한 간접 공수만 제외합니다. 활동별 청구 여부, 간접시간의 휴가 제외 여부 또는 프로젝트 분류를 알 수 없거나 기록이 없으면 비율을 표시하지 않습니다.'],
    vi:['Tỷ lệ tính phí theo giờ cá nhân','Tổng giờ ghi nhận','Giờ tính phí','Giờ không tính phí','Chưa xác định','Tổng kỳ','Bao gồm giờ cá nhân chưa hủy ở dự án đang hoạt động, kể cả bản nháp, đã gửi, trả lại và đã duyệt. Chia giờ tính phí cho tổng giờ sau khi trừ giờ nghỉ được đánh dấu loại trừ. Không tính tỷ lệ nếu thiếu phân loại dự án, hoạt động hay nghỉ phép hoặc chưa có giờ.'],
    en:['Personal logged billable utilization','Logged hours','Billable hours','Non-billable hours','Unresolved hours','Period total','Own active projects only. Draft, submitted, returned and approved entries count. Voided entries are excluded. Billable hours are divided by logged hours after deducting only leave explicitly marked for exclusion. Unknown project or activity classification, unresolved overhead exclusions or no hours withhold the rate.']
   })[locale]??null;
   if(labels){
    const box=el('details');box.className='mono-util-logged';
    const total=logged.totals;
    box.append(el('summary',labels[0]+' · '+pct(total.utilization_percent)),el('p',labels[6]));
    const extra=total.excluded_minutes==null?[]:({ko:['제외 휴가','산정 대상 시간'],vi:['Nghỉ phép loại trừ','Giờ tính tỷ lệ']})[locale]??['Excluded leave','Included hours'];
    table(box,[l.monthLabel,...labels.slice(1,5),...extra,l.percent],[...logged.rows,{...total,month:labels[5]}].map(r=>[r.month,h(r.logged_minutes),h(r.billable_minutes),h(r.nonbillable_minutes),h(r.unclassified_minutes),...(extra.length?[h(r.excluded_minutes),h(r.eligible_minutes)]:[]),pct(r.utilization_percent)]));
    content.append(box);
   }
  }
  const graphic=el('div');graphic.className='mono-util-month-chart';
  const sv=(tag,attrs,text)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!=null)e.textContent=text;return e};
  const colors={billable:'#16849b',nonbillable:'#88a8ba',unknown:'#a88d6e',util:'#188477'};
  const W=960,H=280,L=52,R=58,T=28,B=38,xw=W-L-R,ph=H-T-B,rows=data.rows;
  const hourMax=Math.max(60,...rows.map(r=>r.approved_minutes)),rateMax=Math.max(100,...rows.map(r=>r.approved_utilization_percent??0));
  const step=xw/Math.max(1,rows.length),bw=Math.min(66,step*.56),base=H-B,chart=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'group','aria-label':l.plot}),detail=el('p');detail.className='mono-util-point-detail';detail.setAttribute('role','status');
  const yHours=n=>base-n/hourMax*ph,yRate=n=>base-n/rateMax*ph;
  for(let i=0;i<=5;i++){const y=base-i*ph/5;chart.append(sv('line',{x1:L,y1:y,x2:W-R,y2:y,stroke:'currentColor','stroke-opacity':.15}),sv('text',{x:L-5,y:y+4,'text-anchor':'end',fill:'currentColor','font-size':11},h(hourMax*i/5)),sv('text',{x:W-R+5,y:y+4,fill:'currentColor','font-size':11},pct(rateMax*i/5)))}
  const rateLines=sv('g',{'aria-hidden':'true','pointer-events':'none'});let prev=null;const setDetail=r=>{detail.textContent=r.month+' · '+l.approved+': '+h(r.approved_minutes)+' · '+l.billable+': '+h(r.billable_minutes)+' · '+l.nonbillable+': '+h(r.nonbillable_minutes)+' · '+l.unknown+': '+h(r.unknown_minutes)+' · '+l.available+': '+h(r.available_minutes)+' · '+l.coverage+': '+r.coverage_days+'/'+r.calendar_days+' · '+l.util+': '+pct(r.approved_utilization_percent)};
  for(const [i,r] of rows.entries()){
   const x=L+(i+.5)*step;let stack=0;const group=sv('g',{'data-month':r.month,tabindex:0,role:'button','aria-label':l.point+' '+r.month+' '+h(r.approved_minutes)+' '+pct(r.approved_utilization_percent)});
   for(const [key,color] of Object.entries(colors).filter(([k])=>k!=='util')){const n=r[key+'_minutes'],top=yHours(stack+n);if(n>0)group.append(sv('rect',{x:x-bw/2,y:top,width:bw,height:n/hourMax*ph,fill:color,'data-series':key,'data-minutes':n}));stack+=n}
   if(r.approved_utilization_percent!=null){const y=yRate(r.approved_utilization_percent);if(prev)rateLines.append(sv('line',{x1:prev.x,y1:prev.y,x2:x,y2:y,stroke:'#fff','stroke-width':5}),sv('line',{x1:prev.x,y1:prev.y,x2:x,y2:y,stroke:colors.util,'stroke-width':2.5}));prev={x,y};group.append(sv('circle',{cx:x,cy:y,r:5,fill:colors.util,stroke:'#fff','stroke-width':2,'data-series':'util','data-rate':r.approved_utilization_percent}),sv('text',{x,y:y-10,'text-anchor':'middle',fill:colors.util,'font-size':12,'font-weight':600,stroke:'#fff','stroke-width':3,'paint-order':'stroke'},pct(r.approved_utilization_percent)))}else{prev=null;group.append(sv('text',{x,y:T-10,'text-anchor':'middle',fill:'currentColor','font-size':11},'—'))}
   group.append(sv('rect',{x:x-step/2,y:T,width:step,height:ph,fill:'transparent',class:'mono-util-hit'}),sv('text',{x,y:base+19,'text-anchor':'middle',fill:'currentColor','font-size':12},r.month));
   group.addEventListener('pointerenter',()=>setDetail(r));group.addEventListener('focus',()=>setDetail(r));group.addEventListener('click',()=>setDetail(r));group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setDetail(r)}});chart.append(group)
  }
  chart.append(rateLines);const legend=el('div');legend.className='mono-util-month-legend';for(const [key,text] of [['billable',l.billable],['nonbillable',l.nonbillable],['unknown',l.unknown],['util',l.util]]){const item=el('span'),swatch=el('i');swatch.style.background=colors[key];item.append(swatch,el('span',text));legend.append(item)}
  graphic.append(chart,legend,detail);content.append(graphic);if(!totals.approved_minutes)content.append(el('p',l.noData));if(rows.length)setDetail(rows[rows.length-1]);
  table(content,[l.monthLabel,l.approved,l.billable,l.nonbillable,l.unknown,l.available,l.coverage,l.util,l.share],rows.map(fmt))
 }
 // Clear stale figures and invalidate pending requests even during an incomplete date edit.
 function clearReport(){
  serial++;
  content.replaceChildren();
  status.textContent='';
  submit.disabled=false;
  scopeNote.textContent=scope.value!=='own'?group.note:l.scope;
 }
 async function load(){
  clearReport();
  if(!month.value||!month.checkValidity())return;
  const seq=serial;
  state.utilMonth=month.value;state.utilCount=Number(count.value);state.utilScope=scope.value;state.utilPreset=preset.value;
  status.textContent=l.loading;submit.disabled=true;
  try{const data=await api('GET',path+'?startMonth='+encodeURIComponent(month.value)+'&months='+encodeURIComponent(count.value)+'&scope='+encodeURIComponent(scope.value));if(!isValid()||seq!==serial)return;if(data.scope!==(scope.value==='organization'?'organization_active_project_aggregate':scope.value==='granted'?'granted_active_project_aggregate':'own_active_accessible_projects'))throw Error('Unexpected report scope');paint(data);status.textContent=group.people+': '+data.authorized_people}catch{if(isValid()&&seq===serial){content.replaceChildren();status.textContent=l.error}}finally{if(isValid()&&seq===serial)submit.disabled=false}
 }
 controls.onsubmit=e=>{e.preventDefault();void load()};await load()
}
