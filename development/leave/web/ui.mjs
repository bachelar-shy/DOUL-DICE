import { translate } from '/workplace/leave/i18n.mjs';

const api='/api/workplace/leave';
const byId=id=>document.getElementById(id);
const language=byId('language');
const form=byId('application');
const selected=()=>language.value;
const t=key=>translate(selected(),key);
const listIds=['balances','requests','review','team-list','admin-list'];
let profile;
let readGeneration=0;
let busy=false;
const pendingKeys=new Map();

function node(tag,text,css) {
  const item=document.createElement(tag);
  if (text!==undefined) item.textContent=text;
  if (css) item.className=css;
  return item;
}
function show(id,items) {
  byId(id).replaceChildren(...(items.length?items:[node('li',t('empty'))]));
}
function announce(message) { byId('status').textContent=message; }
function minutes(value,basis) {
  if (value==null) return t('missing');
  const display=new Intl.NumberFormat(selected(),{ maximumFractionDigits:3 });
  return `${value} ${t('minute')} (${display.format(value/basis)} ${t('days')})`;
}
function sessionToken() {
  try {
    const web = sessionStorage.getItem('dice.web.session.v1');
    if (/^[a-f0-9]{64}$/.test(web ?? '')) return web;
    const attendance = JSON.parse(sessionStorage.getItem('dice.attendance.session.v1'));
    if (attendance?.expiresAt > Date.now() && /^[a-f0-9]{64}$/.test(attendance.token)) return attendance.token;
  } catch {}
  return '';
}
async function request(path,body,key) {
  const token=sessionToken();
  const options={credentials:'same-origin',cache:'no-store',headers:{}};
  if (token) options.headers.authorization='Bearer '+token;
  if (body!==undefined) {
    options.method='POST';
    options.headers['content-type']='application/json';
    options.headers['x-dice-csrf']=profile?.csrf||'';
    if (key) options.headers['idempotency-key']=key;
    options.body=JSON.stringify(body);
  }
  const response=await fetch(api+path,options);
  const data=await response.json();
  if (!response.ok) {
    const error=new Error(data.error);
    error.httpStatus=response.status;
    throw error;
  }
  return data;
}
function errorMessage(error) {
  const value=t(error.message);
  return value===error.message?t('service_unavailable'):value;
}
function option(value,label) {
  const control=node('option',label);
  control.value=value;
  return control;
}
function syncUnits(preserve='') {
  const units=profile?.types.find(item=>item.id===form.elements.type.value)?.units||[];
  const unit=form.elements.unit;
  unit.replaceChildren(...units.map(id=>option(id,t(id))));
  if (units.includes(preserve)) unit.value=preserve;
  syncHours();
}
function syncHours() {
  const enabled=form.elements.unit.value==='hour';
  byId('hours').hidden=!enabled;
  for (const name of ['startTime','endTime']) {
    form.elements[name].disabled=!enabled;
    form.elements[name].required=enabled;
  }
}
function fromClock(value) {
  const [hour,minute]=value.split(':').map(Number);
  return hour*60+minute;
}
function draft() {
  const data=Object.fromEntries(new FormData(form));
  const selection={from:data.from,to:data.to,unit:data.unit};
  if (data.unit==='hour') Object.assign(selection,{startMinute:fromClock(data.startTime),endMinute:fromClock(data.endTime)});
  return {type:data.type,selection,...(data.parentId?{parentId:data.parentId}:{})};
}
function caption(item) {
  return `${t(item.type)} · ${item.selection.from} – ${item.selection.to} · ${t(item.selection.unit)}`;
}
function button(key,action) {
  const control=node('button',t(key),'secondary');
  control.type='button';
  control.addEventListener('click',action);
  return control;
}
async function mutate(endpoint,data,after) {
  if (busy) return;
  busy=true;
  const signature=JSON.stringify([endpoint,data]);
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  const key=pendingKeys.get(signature)||Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  pendingKeys.set(signature,key);
  try {
    await request(endpoint,data,key);
    pendingKeys.delete(signature);
    after?.();
    announce(t('saved'));
    await load();
  } catch (error) {
    if (error.httpStatus&&error.httpStatus<500) pendingKeys.delete(signature);
    announce(errorMessage(error));
  } finally { busy=false; }
}
function amendment(item) {
  form.elements.parentId.value=item.id;
  form.elements.type.value=item.type;
  form.elements.from.value=item.selection.from;
  form.elements.to.value=item.selection.to;
  syncUnits(item.selection.unit);
  byId('amend').hidden=false;
  byId('amend').textContent=`${t('amend')} · ${item.id}`;
  form.elements.from.focus();
}
function requestItem(item,review=false) {
  const row=node('li');
  if (review) row.append(node('div',item.employee));
  row.append(node('strong',caption(item)),node('span',t(item.state),'badge'));
  const actions=node('div',undefined,'buttons');
  const act=(label,path)=>actions.append(button(label,()=>mutate('/'+path,{requestId:item.id,version:item.version})));
  if (review) {
    act('approve','approve');act('reject','reject');
    if (item.state==='pending') act('return','return');
  } else if (item.state==='draft'||item.state==='pending') {
    if (item.state==='draft') act('submit','submit');
    act('withdraw','withdraw');
  } else if (item.state==='approved') {
    act('requestCancel','request-cancel');
    actions.append(button('amend',()=>amendment(item)));
  }
  if (actions.childNodes.length) row.append(actions);
  return row;
}
function balanceLine(item) {
  return node('li',`${t(item.type)} · ${t('confirmed')} ${minutes(item.confirmedMinutes,item.dayMinutes)} · ${t('reserved')} ${minutes(item.reservedMinutes,item.dayMinutes)} · ${t('available')} ${minutes(item.availableMinutes,item.dayMinutes)}`);
}
async function load() {
  const generation=++readGeneration;
  try {
    const next=await request('/self');
    const queue=await request('/review');
    if (generation!==readGeneration) return;
    const previousType=form.elements.type.value, previousUnit=form.elements.unit.value;
    profile=next;
    form.elements.type.replaceChildren(...profile.types.map(item=>option(item.id,t(item.id))));
    if (profile.types.some(item=>item.id===previousType)) form.elements.type.value=previousType;
    syncUnits(previousUnit);
    for (const name of ['from','to']) {
      if (!form.elements[name].value) form.elements[name].value=profile.today;
      if (!byId('team').elements[name].value) byId('team').elements[name].value=profile.today;
    }
    show('balances',profile.balances.map(balanceLine));
    show('requests',profile.requests.map(item=>requestItem(item)));
    show('review',queue.map(item=>requestItem(item,true)));
    byId('administration').hidden=!profile.admin;
  } catch(error) { if (generation===readGeneration) announce(errorMessage(error)); }
}
language.addEventListener('change',()=>{
  document.documentElement.lang=selected();
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent=t(element.dataset.i18n);
  for (const id of listIds) show(id,[]);
  byId('estimate').textContent='';
  announce('');
  load();
});
form.elements.type.addEventListener('change',()=>syncUnits());
form.elements.unit.addEventListener('change',syncHours);
form.addEventListener('submit',event=>{
  event.preventDefault();
  if (!form.reportValidity()) return;
  mutate('/draft',draft(),()=>{
    form.elements.parentId.value='';
    byId('amend').hidden=true;
    byId('estimate').textContent='';
  });
});
byId('preview').addEventListener('click',async()=>{
  if (!form.reportValidity()) return;
  try {
    const result=await request('/preview',draft());
    const remaining=Object.entries(result.remainingByYear).map(([year,value])=>
      `${year} · ${t('available')} ${minutes(value,result.dayMinutes)}`);
    byId('estimate').textContent=[minutes(result.minutes,result.dayMinutes),
      ...remaining,`${t('approvers')} · ${result.approvers.join(', ')||t('missing')}`].join('\n');
  } catch(error) { byId('estimate').textContent=errorMessage(error); }
});
function time(minute) {
  return `${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`;
}
byId('team').addEventListener('submit',async event=>{
  event.preventDefault();
  try {
    const entries=await request('/team?'+new URLSearchParams(new FormData(event.currentTarget)));
    show('team-list',entries.map(item=>node('li',`${item.employee} · ${item.day} · ${time(item.startMinute)}–${time(item.endMinute)}`)));
  } catch(error) { announce(errorMessage(error)); }
});
byId('admin').addEventListener('submit',async event=>{
  event.preventDefault();
  try {
    const data=await request('/admin?'+new URLSearchParams(new FormData(event.currentTarget)));
    show('admin-list',data.balances.map(balanceLine));
  } catch(error) { announce(errorMessage(error)); }
});
load();
