const $=id=>document.getElementById(id);
let token='',identity=null,auth=null,mode='fixture',page='',departments=[],busy=false;
const titles={system:'Overview',employees:'Employees & roles',departments:'Departments',sessions:'Sessions',audit:'Audit log'};
const required={system:'system',employees:'directory',departments:'org',sessions:'sessions',audit:'audit'};
const has=cap=>auth?.capabilities.includes(cap);
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const btn=(label,fn)=>{const b=make('button',label);b.type='button';b.onclick=fn;return b};
async function api(path,data){
 const r=await fetch(path,{method:data?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');return j
}
async function login(user,password){
 if(busy)return;busy=true;$('login-error').textContent='';
 try{const login=await api(mode==='fixture'?'/api/dev/login':'/api/auth/login',mode==='fixture'?{user}:{user,password});token=login.token;identity=login.user;auth=await api('/api/me');
  if(!auth.capabilities.length){await api('/api/auth/logout',{});token='';throw Error('Administrator permission required')}
  $('account').textContent=identity.name+' · '+auth.role;$('signout').hidden=false;$('login').hidden=true;$('console').hidden=false;
  for(const b of $('nav').querySelectorAll('[data-page]'))b.hidden=!has(required[b.dataset.page]);
  await openPage(Object.keys(required).find(k=>has(required[k])))
 }catch(e){$('login-error').textContent=e.message}finally{busy=false;$('password').value=''}
}
function cell(row,value){const c=make('td',typeof value==='string'||typeof value==='number'?String(value):null);if(value instanceof Node)c.append(value);row.append(c);return c}
function table(headers,rows){const outer=make('div',null,'table-scroll'),t=make('table'),head=make('thead'),tr=make('tr');for(const h of headers)tr.append(make('th',h));head.append(tr);t.append(head);const body=make('tbody');for(const values of rows){const row=make('tr');for(const v of values)cell(row,v);body.append(row)}t.append(body);outer.append(t);return outer}
function actions(...buttons){const d=make('div');d.append(...buttons.filter(Boolean));return d}
function fields(list,submit,title){
 $('edit-title').textContent=title;$('edit-error').textContent='';const el=$('edit-fields');el.replaceChildren();
 for(const f of list){const l=make('label',f.label);let i;
  if(f.options){i=make('select');for(const [v,n] of f.options)i.append(new Option(n,v))}
  else{i=make('input');i.type=f.type||'text';i.required=f.required??true;i.maxLength=f.max||100;if(i.type==='password')i.minLength=12}
  i.name=f.name;i.value=f.value??'';l.append(i);el.append(l)
 }
 $('edit-form').onsubmit=async e=>{e.preventDefault();const b=$('edit-form').querySelector('button[type=submit]');if(b.disabled)return;b.disabled=true;try{await submit(Object.fromEntries(new FormData($('edit-form'))));$('edit').close();await openPage(page)}catch(e){$('edit-error').textContent=e.message}finally{b.disabled=false}};
 $('edit').showModal()
}
async function change(path,data,question){if(question&&!confirm(question))return;try{await api(path,data);await openPage(page)}catch(e){$('error').textContent=e.message}}
function departmentTree(){
 const root=make('div',null,'org-tree'),seen=new Set();
 function branch(parent,depth){const ul=make('ul');if(depth>32)return ul;for(const d of departments.filter(d=>d.parent_id===parent)){if(seen.has(d.id))continue;seen.add(d.id);const li=make('li');li.append(make('span',d.name));const children=branch(d.id,depth+1);if(children.childElementCount)li.append(children);ul.append(li)}return ul}
 root.append(make('h2','Organization structure'),branch(null,0));if(!departments.length)root.append(make('p','No departments yet.','note'));return root
}
function depOptions(){return [['','Unassigned'],...departments.map(d=>{const parts=[d.name],seen=new Set([d.id]);let p=d.parent_id;while(p&&!seen.has(p)){seen.add(p);const a=departments.find(x=>x.id===p);if(!a)break;parts.unshift(a.name);p=a.parent_id}return [d.id,parts.join(' / ')]})]}
async function openSessionEntries(account,refreshOnly=false){
 const dialog=$('session-detail');
 const result=await api('/api/admin/sessions?user_id='+encodeURIComponent(account.id));
 if(page!=='sessions'||refreshOnly&&(!dialog.open||dialog.dataset.account!==account.id))return;
 dialog.dataset.account=account.id;
 $('session-detail-title').textContent='Active sessions · '+account.name;
 $('session-error').textContent='';
 const rows=result.entries.map(s=>[s.session_id.slice(0,12),new Date(s.expires_at).toLocaleString(),s.current?'Current session':btn('Revoke session',async()=>{
  if(!confirm('Revoke this sign-in for '+account.name+'?'))return;
  try{
   await api('/api/admin/sessions',{action:'revoke',id:account.id,session_id:s.session_id});
   await openSessionEntries(account,true);
  }catch(e){$('session-error').textContent=e.message}
 })]);
 $('session-list').replaceChildren(rows.length?table(['Session ID','Expires','Actions'],rows):make('p','No active sessions.','note'));
 if(!dialog.open)dialog.showModal();
}
function sessionActions(account){
 const other=account.id!==identity.id;
 if(typeof account.manageable!=='boolean')return actions(other?btn('Revoke sessions',()=>change('/api/admin/employees',{action:'revoke',id:account.id},'Sign out all sessions for '+account.name+'?')):null);
 if(!account.manageable||!account.active_sessions)return actions();
 const view=btn('View sessions',async()=>{
  try{await openSessionEntries(account)}catch(e){$('error').textContent=e.message}
 });
 view.dataset.account=account.id;
 return actions(view,other?btn('Revoke all sessions',()=>change('/api/admin/sessions',{action:'revoke-all',id:account.id},'Sign out all sessions for '+account.name+'?')):null);
}
async function openPage(next){
 if(!next||!has(required[next]))return;page=next;$('page-title').textContent=titles[page];$('error').textContent='';const content=$('content');content.replaceChildren();
 for(const b of $('nav').querySelectorAll('[data-page]'))b.classList.toggle('active',b.dataset.page===page);
 try{
  if(next==='system'){const stats=await api('/api/admin/system');if(page!==next)return;const grid=make('div',null,'metrics');for(const [k,l] of [['accounts','Accounts'],['active_sessions','Active sessions'],['rooms','Chats'],['messages','Messages'],['schema','Schema']]){const m=make('div',null,'metric');m.append(make('span',l),make('strong',stats[k]??'—'));grid.append(m)}content.append(grid,make('p','Private '+mode+' environment. No production employee data.','note'));const tr=stats.translation||{};const box=make('section',null,'admin-section');box.append(make('h2','Translation service'),make('p',tr.enabled?'Local model — no external API':'Disabled', 'note'));const metrics=make('div',null,'metrics');for(const [key,label] of [['requests','Requests'],['cache_hits','Cache hits'],['failures','Failures'],['source_characters','Source characters']]){const m=make('div',null,'metric');m.append(make('span',label),make('strong',tr[key]||0));metrics.append(m)}box.append(metrics);content.append(box);return}
  if(next==='employees'){
   const [e,d]=await Promise.all([api('/api/admin/employees'),api('/api/admin/departments')]);if(page!==next)return;departments=d.departments;
   const toolbar=make('div',null,'toolbar');if(has('accounts')&&mode==='pilot')toolbar.append(btn('Add employee',()=>fields([{name:'id',label:'Account ID',max:40},{name:'name',label:'Display name'},{name:'password',label:'Initial password',type:'password',max:128}],v=>api('/api/admin/employees',{action:'create',...v}),'Add employee')));
   if(mode==='fixture')toolbar.append(make('span','Synthetic accounts only. New account registration is enabled in isolated pilot mode.','note'));
   content.append(toolbar,table(['Employee','Account','Department','Job title','Role','Status','Actions'],e.employees.map(p=>{
    const other=p.id!==identity.id,manageable=p.role==='member'||auth.role==='super_admin',edit=(has('accounts')||has('profiles'))&&manageable?btn('Edit profile',()=>fields([{name:'department_id',label:'Department',options:depOptions(),value:p.department_id||''},{name:'job_title',label:'Job title',value:p.job_title,required:false}],v=>api('/api/admin/employees',{action:'profile',id:p.id,department_id:v.department_id||null,job_title:v.job_title}),'Edit employee')):null;
    const role=has('roles')&&other&&p.enabled?btn('Change role',()=>fields([{name:'role',label:'Role',options:['member','org_admin','it_admin','auditor','super_admin'].map(r=>[r,r]),value:p.role}],v=>api('/api/admin/employees',{action:'role',id:p.id,role:v.role}),'Change role')):null;
    const enabled=has('accounts')&&other&&manageable?btn(p.enabled?'Disable':'Enable',()=>change('/api/admin/employees',{action:'enabled',id:p.id,enabled:!p.enabled},(p.enabled?'Disable ':'Enable ')+p.name+'?')):null;
    return [p.name,p.id,departments.find(d=>d.id===p.department_id)?.name||'—',p.job_title||'—',p.role,p.enabled?'Active':'Disabled',actions(edit,role,enabled)]
   })));return
  }
  if(next==='departments'){
   const d=await api('/api/admin/departments');if(page!==next)return;departments=d.departments;
   content.append(departmentTree(),make('p','Create hierarchical departments and assign employee profiles.','note'),btn('Create department',()=>fields([{name:'name',label:'Department name',max:80},{name:'parent_id',label:'Parent department',options:[['','Root'],...depOptions().slice(1)]}],v=>api('/api/admin/departments',{action:'create',name:v.name,parent_id:v.parent_id||null}),'Create department')),table(['Department','Parent','Actions'],departments.map(d=>[d.name,departments.find(p=>p.id===d.parent_id)?.name||'Root',actions(btn('Rename',()=>fields([{name:'name',label:'Name',value:d.name,max:80}],v=>api('/api/admin/departments',{action:'rename',id:d.id,name:v.name}),'Rename department')),btn('Move',()=>fields([{name:'parent_id',label:'New parent',options:[['','Root'],...depOptions().slice(1).filter(([id])=>id!==d.id)],value:d.parent_id||''}],v=>api('/api/admin/departments',{action:'move',id:d.id,parent_id:v.parent_id||null}),'Move department')), btn('Delete empty department',()=>change('/api/admin/departments',{action:'delete',id:d.id},'Delete '+d.name+'?')))])));return
  }
  if(next==='sessions'){const d=await api('/api/admin/sessions');if(page!==next)return;content.append(table(['Employee','Account','Active sessions','Latest expiry','Actions'],d.sessions.map(s=>[s.name,s.id,s.active_sessions,s.latest_expiry?new Date(s.latest_expiry).toLocaleString():'—',sessionActions(s)])));return}
  if(next==='audit'){const d=await api('/api/admin/audit');if(page!==next)return;content.append(table(['Time','Actor','Action','Target','Details'],d.logs.map(l=>[new Date(l.created_at).toLocaleString(),l.actor_id,l.action,l.target_id,make('span',JSON.stringify(l.details))])));return}
 }catch(e){if(page===next)$('error').textContent=e.message}
}
$('minh').onclick=()=>login('minh');$('jiwon').onclick=()=>login('jiwon');$('pilot').onsubmit=e=>{e.preventDefault();login($('username').value,$('password').value)};
$('signout').onclick=async()=>{try{await api('/api/auth/logout',{})}catch{}location.reload()};$('refresh').onclick=()=>openPage(page);$('edit-cancel').onclick=()=>$('edit').close();
$('session-close').onclick=()=>$('session-detail').close();
$('session-detail').onclose=async()=>{
 const account=$('session-detail').dataset.account;
 if(page!=='sessions')return;
 await openPage('sessions');
 if(page!=='sessions')return;
 const target=[...$('content').querySelectorAll('button[data-account]')].find(b=>b.dataset.account===account)||$('refresh');
 target.focus();
};
for(const b of $('nav').querySelectorAll('[data-page]'))b.onclick=()=>openPage(b.dataset.page);
api('/api/info').then(info=>{mode=info.mode;$('fixture').hidden=mode!=='fixture';$('pilot').hidden=mode!=='pilot';$('mode-note').textContent=mode==='fixture'?'Private fixture preview — synthetic test accounts only.':'Isolated pilot account.'}).catch(e=>$('login-error').textContent=e.message)
