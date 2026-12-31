import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import {directory} from './admin-lookup-fixture.mjs';

const require=createRequire(import.meta.url);
const {parseHTML}=require(process.env.LINKEDOM_PATH||'linkedom');
const read=name=>readFileSync(new URL('../apps/admin/v016/'+name,import.meta.url),'utf8');

test('initial setting search is a named native searchbox with a valid result reference',()=>{
 const {document}=parseHTML(read('index.html'));
 const input=document.getElementById('feature-search');
 assert.equal(input.type,'search');
 assert.equal(input.getAttribute('aria-label'),'Find a setting');
 assert.equal(input.getAttribute('aria-expanded'),null);
 assert.ok(document.getElementById(input.getAttribute('aria-controls')).hidden)
});

async function mountDirectory(restricted,language="en",attendance=null){
  const fixture=directory(restricted,attendance);
  const {document,window}=parseHTML(read('index.html'));
  const {HTMLElement,HTMLSelectElement,Node,Event}=window;
  const value=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');
  if(!value.set)Object.defineProperty(HTMLSelectElement.prototype,'value',{
   ...value,set(v){for(const o of this.options)o.toggleAttribute('selected',o.value===v)}
  });
  Object.defineProperty(document,'activeElement',{value:document.body,writable:true});
  HTMLElement.prototype.focus=function(){document.activeElement=this};
  for(const el of document.querySelectorAll('[data-i18n],[data-i18n-aria]')){
   const original=el.dataset;
   Object.defineProperty(el,'dataset',{value:new Proxy(original,{get(target,key){
    if(key==='i18n'||key==='i18nAria')return el.getAttribute(key==='i18n'?'data-i18n':'data-i18n-aria');
    return target[key]
   }})})
  }
  function Option(text,value){
   const o=document.createElement('option');o.textContent=text;o.value=value;return o
  }
  const context=vm.createContext({document,window,Node,Option,navigator:{language},location:{search:''},
   sessionStorage:{getItem:()=>'a'.repeat(64),setItem(){}},URLSearchParams,TextDecoder,
   fetch:async(path,{method})=>({ok:true,status:200,json:async()=>fixture.read(path,method)})});
  vm.runInContext(read('admin.js'),context);
  await new Promise(resolve=>setImmediate(resolve));
  return {document,fixture,Event};
}

test('Attendance admin entry requires pilot admission and configurator capability',async()=>{
 const disabled=await mountDirectory(false);
 assert.equal(disabled.document.getElementById('attendance-admin-entry').hidden,true);
 assert.ok(disabled.fixture.calls.every(([,path])=>path!=='/api/workplace/attendance/today'));
 const unadmitted=await mountDirectory(false,'en',{advertisePublicly:true});
 assert.equal(unadmitted.document.getElementById('attendance-admin-entry').hidden,true);
 assert.ok(unadmitted.fixture.calls.every(([,path])=>path!=='/api/workplace/attendance/today'));
 const enabledButNotConfigurator=await mountDirectory(false,'en',{admitted:true,canConfigure:false});
 assert.equal(enabledButNotConfigurator.document.getElementById('attendance-admin-entry').hidden,true);
 assert.equal(enabledButNotConfigurator.fixture.calls.filter(([,path])=>path==='/api/workplace/attendance/today').length,1);
 const configurator=await mountDirectory(false,'en',{admitted:true,canConfigure:true,employeeId:'qa-owner'});
 const button=configurator.document.getElementById('attendance-admin-entry');
 assert.equal(configurator.document.querySelectorAll('#attendance-admin-entry').length,1);
 assert.equal(button.hidden,false);
 assert.equal(button.textContent,'Attendance settings');
 assert.equal(configurator.fixture.denied.length,0);
});

for(const restricted of [false,true]){
 test('setting search preserves keyboard navigation and capability filtering, restricted='+restricted,async()=>{
  const {document,fixture,Event}=await mountDirectory(restricted);
  const search=document.getElementById('feature-search'),results=document.getElementById('feature-results');
  const fill=text=>{search.value=text;search.oninput()};
  const press=(element,key)=>{const event=new Event('keydown',{bubbles:true,cancelable:true});event.key=key;element.dispatchEvent(event)};
  assert.equal(search.getAttribute('aria-expanded'),null);
  search.focus();fill('Administrator Permissions');
  assert.equal(results.hidden,false);
  assert.equal(search.getAttribute('aria-expanded'),null);
  const buttons=[...results.querySelectorAll('button')];
  assert.deepEqual(buttons.map(b=>b.dataset.resultPage),restricted?[]:['roles']);
  if(!restricted){press(search,'ArrowDown');assert.equal(document.activeElement,buttons[0])}
  press(document.activeElement,'Escape');
  assert.equal(results.hidden,true);assert.equal(search.value,'');
  assert.equal(document.activeElement,search);assert.equal(search.getAttribute('aria-expanded'),null);
  fill('Member');press(search,'Enter');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(document.getElementById('page-title').textContent,'Employees & roles');
  assert.equal(results.hidden,true);assert.deepEqual(fixture.denied,[]);
  assert.ok(fixture.calls.every(([method])=>method==='GET'))
 });
}

test('audited Admin foregrounds have at least 4.5:1 contrast on the observed surfaces',()=>{
 const css=read('admin.css').replace(/\/\*[\s\S]*?\*\//g,'');
 const rules=[...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(m=>[m[1].trim().split(',').map(s=>s.trim()),m[2]]);
 const cases=[
  {name:'nav headings',scoped:'.nav-section h2',fallback:'nav h2',background:'#f9fafb'},
  {name:'nav note',scoped:'#nav > .note',fallback:'.note',background:'#f9fafb'},
  {name:'breadcrumb',scoped:'#admin-breadcrumb',fallback:'.eyebrow',background:'#ffffff'},
  {name:'selected member metric',scoped:'.employee-metric.selected span',fallback:'.employee-metric span',background:'#f3f7ff'},
  {name:'lookup hint',scoped:'#employee-lookup-hint',surface:'.employee-departments'},
  {name:'selected department count',scoped:'.employee-department-button small',surface:'.employee-department-button.selected'},
  {name:'lookup status',scoped:'.employee-departments [role=status]',fallback:'.note',surface:'.employee-departments'},
  {name:'tree toggle',scoped:'.employee-tree-toggle',surface:'.employee-departments'},
  {name:'hovered result group',scoped:'.feature-result-group',surface:'button:hover'}
 ];
 function color(selector,property="color"){
  return rules.filter(([selectors])=>selectors.includes(selector)).map(([,attrs])=>
   attrs.split(';').find(a=>a.trim().startsWith(property+':'))?.split(':')[1].trim()).filter(Boolean).at(-1)
 }
 function luminance(hex){
  return hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255)
   .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
   .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)
 }
 const ratios=cases.map(({name,scoped,fallback,surface,background})=>{
  const bg=surface?color(surface,"background"):background;
  assert.match(bg,/^#[a-f0-9]{6}$/i);
  const fg=color(scoped)||color(fallback);
  assert.ok(fg,name);
  const values=[luminance(fg),luminance(bg)].sort((a,b)=>b-a);
  return [name,(values[0]+.05)/(values[1]+.05)]
 });
 console.log(JSON.stringify(Object.fromEntries(ratios.map(([name,ratio])=>[name,Number(ratio.toFixed(2))]))));
 assert.ok(ratios.every(([,ratio])=>ratio>=4.5),JSON.stringify(ratios))
});

for(const [language,roleTerm,empty] of [
 ['en','Administrator Permissions','No matching content found'],
 ['ko','관리자 권한','일치하는 콘텐츠가 없습니다'],
 ['vi','Quyền quản trị viên','Không tìm thấy nội dung phù hợp']
])for(const restricted of [false,true]){
 test('roster and capability boundaries '+language+' restricted='+restricted,async()=>{
  const {document,fixture}=await mountDirectory(restricted,language);
  const q=selector=>document.querySelector(selector);
  const ids=()=>[...document.querySelectorAll('.employee-detail-link')].map(b=>b.dataset.employeeId);
  const fill=(selector,value)=>{const input=q(selector);input.value=value;input.oninput()};
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const initial=ids();
  assert.equal(initial.length,20);
  assert.equal(document.documentElement.lang,language);
  assert.equal(q('#org-mode').getAttribute('aria-pressed'),'true');
  assert.equal(q('#nav [aria-current=page]').dataset.page,'employees');
  assert.ok(q('#admin-breadcrumb').textContent.endsWith(q('#page-title').textContent));
  assert.equal(q('#product-mode').hidden,restricted);
  assert.equal(Boolean(q('#employee-lookup-hint')),!restricted);
  assert.equal(Boolean(q('.employee-commands')),!restricted);
  fill('#feature-search',roleTerm);
  assert.equal(q('#feature-results button')?.dataset.resultPage,restricted?undefined:'roles');
  fill('#feature-search','');
  if(!restricted){
   const check=q('tbody .member-check');
   check.checked=true;check.onchange();
   assert.equal(q('.batch-selection button').disabled,false);
  }
  fill('.employee-lookup input','REA_NO_MATCH_20261213');
  assert.equal(q('.employee-departments [role=status]').textContent,empty);
  assert.equal(q('.employee-department-list').hidden,true);
  assert.deepEqual(ids(),initial);
  if(!restricted)assert.equal(q('tbody .member-check').checked,true);
  fill('.employee-tools input','qa-08');
  fill('.employee-lookup input','R10');
  assert.deepEqual(ids(),['qa-08']);
  assert.equal(q('.employee-lookup-hit').dataset.employeeId,'qa-10');
  fill('.employee-tools input','');
  fill('.employee-lookup input','');
  if(!restricted){
   const check=q('tbody .member-check');
   check.checked=true;check.onchange();
  }
  const child=q('[data-department=design]'),toggle=q('[data-department-toggle=root]');
  child.click();
  assert.deepEqual(ids(),[]);
  toggle.click();
  assert.equal(child.parentElement.hidden,true);
  toggle.click();
  assert.equal(child.parentElement.hidden,false);
  assert.equal(child.getAttribute('aria-pressed'),'true');
  q('[data-department=all]').click();
  assert.deepEqual(ids(),initial);
  if(!restricted){
   assert.equal(q('.batch-selection button').disabled,true);
   assert.equal(q('tbody .member-check').checked,false);
   q('#product-mode').click();await settle();
   assert.equal(q('#nav [aria-current=page]').dataset.productPage,'messenger');
   assert.equal(q('#product-mode').getAttribute('aria-pressed'),'true');
   for(const kind of ['edit','recall']){
    assert.equal(q('[name='+kind+'_seconds]').value,'86400');
    assert.equal(q('[name='+kind+'_allowed]').checked,true);
   }
   q('#org-mode').click();await settle();
   q('[data-org-page=roles]').click();await settle();
   const details=q('.role-details');
   details.scrollIntoView=()=>{};
   q('#content tbody button').click();
   assert.ok(document.activeElement===details);
   assert.match(details.textContent,/Viewer/);
   assert.match(details.textContent,/qa-08/);
   details.querySelector('button').click();
   assert.ok(details.hidden);
   assert.ok(document.activeElement===q('#content input[type=search]'));
  }
  assert.deepEqual(fixture.denied,[]);
  assert.ok(fixture.calls.every(([method])=>method==='GET'));
 });
}

for(const restricted of [false,true]){
 test('employee drawer follows roster order and restores its invoker, restricted='+restricted,async()=>{
  const {document,fixture,Event}=await mountDirectory(restricted);
  const q=selector=>document.querySelector(selector);
  const wait=()=>new Promise(resolve=>setImmediate(resolve));
  const escape=()=>{
   const e=new Event('keydown',{bubbles:true,cancelable:true});
   e.key='Escape';document.activeElement.dispatchEvent(e);
  };
  // LinkeDOM models the handlers only. Native focus and clipping need Chrome.
  const dialog=q('#employee-detail');
  dialog.show=()=>{dialog.open=true};
  dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new Event('close'))};
  const trigger=q('.employee-detail-link[data-employee-id=qa-08]');
  trigger.click();await wait();
  assert.ok(dialog.open&&document.activeElement===q('#employee-detail-close'));
  assert.equal(q('#employee-detail-summary small').textContent,'qa-08');
  assert.equal(q('#employee-more').hidden,restricted);
  assert.equal(q('#employee-detail-fields').textContent.includes('qa-eight@example.invalid'),!restricted);
  for(const name of ['job','custom','access','basic']){
   const tab=q('#employee-tab-'+name);
   tab.click();
   assert.equal(tab.getAttribute('aria-selected'),'true');
   assert.equal(q('#employee-detail-panel').getAttribute('aria-labelledby'),tab.id);
  }
  if(!restricted){
   q('#employee-more').click();
   const actions=[...document.querySelectorAll('#employee-more-actions button')];
   assert.deepEqual(actions.map(x=>x.textContent),['Change department','Edit profile','Role','Reset password','Suspend','Edit employee record']);
   assert.ok(document.activeElement===actions[0]);
   escape();
   assert.ok(dialog.open&&q('#employee-more-actions').hidden&&document.activeElement===q('#employee-more'));
  }
  q('#employee-next').click();await wait();
  assert.equal(q('#employee-detail-summary small').textContent,'qa-09');
  q('#employee-prev').click();await wait();
  assert.equal(q('#employee-detail-summary small').textContent,'qa-08');
  escape();
  assert.ok(!dialog.open&&document.activeElement===trigger);
  trigger.click();await wait();
  q('#employee-detail-close').click();
  assert.ok(!dialog.open&&document.activeElement===trigger);
  assert.deepEqual(fixture.denied,[]);
  assert.ok(fixture.calls.every(([method])=>method==='GET'));
  if(restricted)assert.ok(fixture.calls.every(([,path])=>!path.includes('staff-record')));
 });
}
