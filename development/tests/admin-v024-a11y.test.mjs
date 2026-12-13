import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import {directory} from './admin-lookup-fixture.mjs';

const require=createRequire(import.meta.url);
const {parseHTML}=require(process.env.LINKEDOM_PATH||'/opt/homebrew/lib/node_modules/openclaw/node_modules/linkedom');
const read=name=>readFileSync(new URL('../apps/admin/v016/'+name,import.meta.url),'utf8');

test('initial setting search is a named native searchbox with a valid result reference',()=>{
 const {document}=parseHTML(read('index.html'));
 const input=document.getElementById('feature-search');
 assert.equal(input.type,'search');
 assert.equal(input.getAttribute('aria-label'),'Find a setting');
 assert.equal(input.getAttribute('aria-expanded'),null);
 assert.ok(document.getElementById(input.getAttribute('aria-controls')).hidden)
});

for(const restricted of [false,true]){
 test('setting search preserves keyboard navigation and capability filtering, restricted='+restricted,async()=>{
  const fixture=directory(restricted);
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
  const context=vm.createContext({document,window,Node,Option,navigator:{language:'en'},location:{search:''},
   sessionStorage:{getItem:()=>'a'.repeat(64),setItem(){}},URLSearchParams,TextDecoder,
   fetch:async(path,{method})=>({ok:true,status:200,json:async()=>fixture.read(path,method)})});
  vm.runInContext(read('admin.js'),context);
  await new Promise(resolve=>setImmediate(resolve));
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
 const css=read('admin.css');
 const rules=[...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(m=>[m[1].trim().split(',').map(s=>s.trim()),m[2]]);
 const cases=[
  {name:'nav headings',scoped:'.nav-section h2',fallback:'nav h2',background:'#f9fafb'},
  {name:'nav note',scoped:'#nav > .note',fallback:'.note',background:'#f9fafb'},
  {name:'breadcrumb',scoped:'#admin-breadcrumb',fallback:'.eyebrow',background:'#ffffff'},
  {name:'selected member metric',scoped:'.employee-metric.selected span',fallback:'.employee-metric span',background:'#f3f7ff'}
 ];
 function foreground(selector){
  return rules.filter(([selectors])=>selectors.includes(selector)).map(([,attrs])=>
   attrs.match(/(?:^|;)\s*color:\s*(#[\da-f]{6})(?:;|$)/i)?.[1]).filter(Boolean).at(-1)
 }
 function luminance(hex){
  return hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255)
   .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
   .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)
 }
 const ratios=cases.map(({name,scoped,fallback,background})=>{
  const fg=foreground(scoped)||foreground(fallback);
  assert.ok(fg,name);
  const values=[luminance(fg),luminance(background)].sort((a,b)=>b-a);
  return [name,(values[0]+.05)/(values[1]+.05)]
 });
 console.log(JSON.stringify(Object.fromEntries(ratios.map(([name,ratio])=>[name,Number(ratio.toFixed(2))]))));
 assert.ok(ratios.every(([,ratio])=>ratio>=4.5),JSON.stringify(ratios))
});
