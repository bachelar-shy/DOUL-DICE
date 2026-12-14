// Synthetic Admin Console DOM events. Browser rendering and native input are
// exercised separately by feedback-postgres-browser.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const {parseHTML}=createRequire(import.meta.url)(process.env.LINKEDOM_PATH||'/opt/homebrew/lib/node_modules/openclaw/node_modules/linkedom');
const read=path=>readFileSync(new URL('../apps/'+path,import.meta.url),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function mount(language,admin,packageSave){
 const {document,window}=parseHTML(read('admin/v016/index.html'));
 const {HTMLElement,HTMLSelectElement,Node}=window;
 const value=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');
 if(!value.set)Object.defineProperty(HTMLSelectElement.prototype,'value',{
  ...value,set(v){for(const o of this.options)o.toggleAttribute('selected',o.value===v)}
 });
 Object.defineProperty(document,'activeElement',{value:document.body,writable:true});
 HTMLElement.prototype.focus=function(){this.ownerDocument.activeElement=this};
 function Option(text,value){const o=document.createElement('option');o.textContent=text;o.value=value;return o}
 const token='a'.repeat(64),prefix='/api/phase2/v1/feedback';
 const routes={
  '/api/info':{mode:'pilot'},'/api/me':{role:admin?'super_admin':'member',capabilities:['feedback_admin']},
  '/api/me/profile':{profile:{id:'synthetic-operator',name:'Test'}},
  [prefix+'/capabilities']:{enabled:true,is_triage:true,is_manager:true,is_role_admin:admin},
  [prefix+'/admin/assignees']:{items:[]},[prefix+'/admin/reports?limit=50']:{items:[],counts_by_status:{}}
 };
 const changes=[],fixture={revision:0,enabled:true,read:true,conflict:false,reads:0,changes};
 const fetch=async(path,opts)=>{
  if(packageSave&&path.startsWith(prefix+'/admin/packages')){
   const pkg={id:'test-package',package_code:'fixture',title:'Synthetic',revision:1,approval_state:'draft'};
   if(path===prefix+'/admin/packages')return Response.json({items:[pkg]});
   if(path===prefix+'/admin/packages/test-package')return Response.json({package:pkg,reports:[]});
   if(path===prefix+'/admin/packages/test-package/links')return packageSave(opts);
  }
  if(Object.hasOwn(routes,path))return Response.json(routes[path]);
  assert.equal(path,prefix+'/admin/automation-access');
  assert.equal(opts.headers.Authorization,'Bearer '+token);
  if(opts.method==='PATCH'){
   assert.match(opts.headers['Idempotency-Key'],/^[a-f0-9-]{36}$/);
   const change=JSON.parse(opts.body);changes.push(change);
   if(fixture.conflict)return Response.json({},{status:409});
   fixture.revision++;
   fixture[change.scope??'enabled']=change.enabled
  }else fixture.reads++;
  const {revision,enabled}=fixture;
  return Response.json({revision,enabled,items:['read','progress','read_evidence_images','link_release','complete'].map(scope=>({
   label:'fixture-'+scope,account:'test-service',scope,enabled:scope!=='read'||fixture.read,
   effective:enabled&&(scope!=='read'||fixture.read),expires_at:'2039-01-01T00:00:00Z',last_used_at:null,
   last_recorded_at:scope==='progress'?'2026-01-01T00:00:00Z':null
  }))})
 };
 const context=vm.createContext({document,window,Node,Option,navigator:{language},location:{search:'?page=feedback'},
  sessionStorage:{getItem:()=>token,setItem(){}},URLSearchParams,AbortSignal,crypto,fetch});
 for(const file of ['admin/v016/admin.js','web/v018/feedback-ui.js','web/v018/feedback-admin.js'])vm.runInContext(read(file),context);
 await tick();
 assert.ok(document.querySelector('#feedback-admin .fb-filters'),document.querySelector('#login-error').textContent);
 return {document,fixture,auditAction:context.auditAction}
}
test('Feedback manager cannot open automation settings',async()=>{
 const {document,fixture}=await mount('en',false);
 assert.doesNotMatch(document.querySelector('#feedback-admin').textContent,/Automation access/);
 assert.equal(fixture.reads,0)
});
for(const [language,name,unknown] of [['ko','자동화 권한','알 수 없음'],['vi','Quyền tự động hóa','Không rõ'],['en','Automation access','Unknown']]){
 test('Admin Console → Feedback Center → '+name,async()=>{
  const {document,fixture,auditAction}=await mount(language,true);
  const action=auditAction('feedback.automation.access');
  assert.equal(action.querySelector('span').textContent, {en:'Feedback automation access changed',ko:'제보 자동화 권한 변경',vi:'Thay đổi quyền tự động hóa góp ý'}[language]);
  assert.equal(action.querySelector('small').textContent,'feedback.automation.access');
  const tab=()=>[...document.querySelectorAll('#feedback-admin button')].find(b=>b.textContent===name);
  tab().click();await tick();
  assert.equal(tab().getAttribute('aria-pressed'),'true');
  const panel=()=>document.querySelector('#fb-automation-access');
  assert.ok(panel().textContent.includes(unknown));
  assert.equal(panel().querySelectorAll('time').length,6);
  assert.equal(panel().querySelectorAll('[role=switch][aria-label]').length,6);
  const control=scope=>panel().querySelector('[data-scope="'+scope+'"]');
  for(const scope of ['read','master','master','read']){
   const revision=fixture.revision,enabled=control(scope).getAttribute('aria-checked')==='false';
   control(scope).click();await tick();
   assert.deepEqual(fixture.changes.at(-1),scope==='master'?{revision,enabled}:{revision,enabled,label:'fixture-read',scope});
   assert.ok(document.activeElement===control(scope));
   assert.equal(control(scope).getAttribute('aria-checked'),String(enabled));
   assert.equal(control('read').closest('tr').dataset.effective,String(fixture.read&&fixture.enabled))
  }
  fixture.conflict=true;control('read').click();await tick();
  assert.equal(panel(),null);
  assert.ok(document.querySelector('#feedback-admin [role=alert]'));
  document.activeElement.click();await tick();
  assert.equal(fixture.changes.length,5);
  assert.equal(fixture.reads,2);
  assert.equal(control('read').getAttribute('aria-checked'),'true')
 })
}

test('a pending package PATCH cannot reopen Packages after navigation to Automation access',async()=>{
 const save=Promise.withResolvers();
 let method;
 const {document,fixture}=await mount('en',true,opts=>{method=opts.method;return save.promise});
 const button=name=>[...document.querySelectorAll('#feedback-admin button')].find(b=>b.textContent===name);
 button('Development packages').click();await tick();
 button('Details').click();await tick();
 button('Save changes').click();await tick();
 assert.equal(method,'PATCH');
 button('Automation access').click();await tick();
 const panel=document.getElementById('fb-automation-access');
 assert.ok(panel?.textContent.includes('Unknown'));
 save.resolve(Response.json({}));await tick();
 assert.equal(button('Automation access').getAttribute('aria-pressed'),'true');
 assert.equal(document.getElementById('fb-automation-access'),panel);
 assert.equal(fixture.reads,1);
});
