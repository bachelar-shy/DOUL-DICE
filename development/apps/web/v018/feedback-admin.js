/* Independent feedback administration. Existing admin console owns authentication. */
(()=>{
 'use strict';
 let disposeCurrent=null;
 const priorities={p0:'P0',p1:'P1',p2:'P2',p3:'P3'};
 function mount(root,{alive=()=>root.isConnected,cap}={}){
  disposeCurrent?.();
  const {request,tr,el,btn,field,select,input,area,errorText,reportContent,statusBadge,matchingReportPage,cleanUrls,downloadFile,categories,statuses,modules,severities,transitions,approval,lanes}=window.diceFeedback;
  if(!cap?.is_triage)throw Object.assign(Error('Permission unavailable'),{status:403});
  const state={epoch:0,view:'reports',filter:{q:'',status:'',category:'',priority:'',severity:'',module:'',assignee_id:''},rows:[],selected:new Map(),detail:null,urls:new Set(),people:[],disposed:false,busy:false};
  const completionFilter={category:'',module:'',from:'',through:''};
  const valid=(e=state.epoch)=>!state.disposed&&alive()&&state.epoch===e;
  const release=()=>{state.disposed=true;state.epoch++;cleanUrls(state.urls)};
  disposeCurrent=release;
  const frame=el('div',null,'fb-admin');frame.id='feedback-admin';root.append(frame);
  const title=el('div',null,'fb-admin-top'),tabs=el('div',null,'fb-inline'),notice=el('p',null,'fb-muted'),body=el('div');
  notice.setAttribute('role','status');notice.id='fb-admin-notice';
  title.append(el('p',tr('Report an issue or suggest an improvement.'),'fb-muted'),tabs);
  frame.append(title,notice,body);
  const tabDefs=[['reports','Reports'],['completed','Completed'],...(cap.is_manager?[['packages','Development packages'],['cleanup','Cleanup expired drafts']]:[]),...(cap.is_role_admin?[['roles','Feedback roles'],['automation','Automation access']]:[])];
  function tabsUpdate(){tabs.replaceChildren();for(const [v,label] of tabDefs){const b=btn(label,()=>void open(v));b.setAttribute('aria-pressed',String(state.view===v));b.classList.toggle('fb-primary',state.view===v);tabs.append(b)}}
  const clear=()=>{cleanUrls(state.urls);body.replaceChildren();notice.textContent=''};
  const names=()=>Object.fromEntries(state.people.map(p=>[p.id,p.name+' · '+p.id]));
  const personLabel=id=>state.people.find(p=>p.id===id)?.name??id??tr('Unassigned');
  const reportModule=row=>row.classified_module??row.context?.module??'other';
  function error(parent,e,again){const row=el('div',null,'fb-inline');const p=el('p',errorText(e),'fb-error');p.setAttribute('role','alert');row.append(p);if(again)row.append(btn('Retry',again));parent.append(row);return row}
  async function action(parent,button,fn,after,{method='POST'}={}){
   if(button.disabled)return;button.disabled=true;
   // A completed save may refresh its own view, never a subsequently selected tab.
   const started=state.epoch;
   const old=parent.querySelector('.fb-operation-error');old?.remove();
   try{await fn();if(!valid(started))return;notice.textContent=tr('Operation completed.');await after?.()}
   catch(e){if(!valid(started))return;const p=el('p',errorText(e),'fb-error fb-operation-error');p.setAttribute('role','alert');parent.append(p);button.disabled=false}
   finally{if(button.isConnected&&!button.dataset.completed)button.disabled=false}
  }
  function operation(parent,label,path,bodyFn,after,method='POST'){
   let previous=null;const b=btn(label,()=>void action(parent,b,async()=>{
    const data=bodyFn();if(data===undefined)return;const serialized=JSON.stringify(data);
    if(!previous||previous.serialized!==serialized)previous={serialized,key:crypto.randomUUID()};
    await request(path,{method,body:data,key:previous.key});previous=null
   },after));parent.append(b);return b
  }
  async function open(view,detail=null){
   state.view=view;state.detail=detail;const e=++state.epoch;clear();tabsUpdate();if(root.closest('.main'))root.closest('.main').scrollTop=0;
   const loading=el('p',tr('Loading…'),'fb-muted');loading.setAttribute('role','status');body.append(loading);
   try{
    if(view==='automation'){
     tabs.querySelector('[aria-pressed=true]').focus();
     const access=await request('/admin/automation-access');
     if(valid(e))automation(e,access);
     return
    }
    const {items}=await request('/admin/assignees');if(!valid(e))return;state.people=items;loading.remove();
    if(view==='reports'||view==='completed')await reports(e,detail,view);
    else if(view==='packages')await packages(e,detail);
    else if(view==='roles')await roles(e);
    else await cleanup(e);
   }catch(err){if(valid(e)){loading.remove();body.replaceChildren();error(body,err,()=>void open(view,detail))}}
  }
  async function reports(e,detail,view){
   const completed=view==='completed';
   const values=completed?completionFilter:state.filter;
   const filter=el('form',null,'fb-filters'),fields={};
   const common=[['category','Type',categories],['module','Module',modules]];
   if(completed){
    fields.from=input('date',values.from);fields.through=input('date',values.through);
    filter.append(field('Completed from (UTC+7)',fields.from),field('Completed through (UTC+7)',fields.through));
    fields.from.oninput=fields.through.oninput=()=>fields.through.setCustomValidity('')
   }else{
    fields.q=input('search',values.q,120);fields.q.placeholder=tr('Search');filter.append(field('Search',fields.q))
   }
   const options=completed?common:[['status','Status',statuses],...common,['priority','Priority',priorities],['severity','Severity',severities],['assignee_id','Assignee',names()]];
   for(const [k,label,optionsForField] of options){
    const s=select(optionsForField,values[k],label,true);fields[k]=s;filter.append(field(label,s))
   }
   const search=el('button',tr('Search'),'fb-button fb-primary');search.type='submit';filter.append(search);
   filter.onsubmit=ev=>{
    ev.preventDefault();
    if(completed&&fields.from.value&&fields.through.value&&fields.from.value>fields.through.value){
     fields.through.setCustomValidity(tr('Completion start date must be on or before the end date.'));fields.through.reportValidity();return
    }
    for(const [k,v] of Object.entries(fields))values[k]=v.value;
    void open(view)
   };
   const metrics=el('div',null,'fb-admin-metrics'),toolbar=el('div',null,'fb-admin-top'),layout=el('div',null,'fb-admin-list'),left=el('section',null,'fb-admin-table-wrap'),right=el('section',null,'fb-admin-detail');right.id='fb-admin-detail';right.setAttribute('aria-label',tr('Details'));
   if(!completed)body.append(metrics);
   body.append(filter,toolbar,layout);layout.append(left,right);
   state.rows=[];
   let nextCursor=null,continuation=null,fetching=false,scanError=null;
   const visibleIds=new Set();
   const totalSelected=el('span',null,'fb-muted');
   let packageButton=null;
   if(!completed&&cap.is_manager)packageButton=btn('Create development package',()=>void createPackage(), 'fb-button fb-primary');
   function selected(){totalSelected.textContent=tr('Reports selected')+' · '+state.selected.size;if(packageButton)packageButton.disabled=!state.selected.size}
   if(!completed)toolbar.append(totalSelected);
   if(packageButton)toolbar.append(packageButton);
   toolbar.append(btn('Refresh',()=>void open(view,state.detail)));selected();
   const table=el('table'),thead=el('thead'),head=el('tr'),tbody=el('tbody');table.append(thead,tbody);thead.append(head);
   const checkAll=el('input');checkAll.type='checkbox';checkAll.setAttribute('aria-label',tr('Select visible reports'));
   if(!completed){const selectionHead=el('th');selectionHead.scope='col';selectionHead.append(checkAll);head.append(selectionHead)}
   for(const h of ['Report number','Status','Module',...(completed?['Type','Completed on']:['Priority','Assignee'])]){const th=el('th',tr(h));th.scope='col';head.append(th)}
   left.append(table);
   const empty=el('p',tr('No matching reports.'),'fb-muted');empty.hidden=true;left.append(empty);
   const scanStatus=completed?el('p',null,'fb-message fb-muted'):null;
   if(scanStatus){scanStatus.setAttribute('role','status');left.append(scanStatus)}
   const more=btn('Load more',()=>void load(true));more.hidden=true;left.append(more);
   function checkSelection(){
    const boxes=[...tbody.querySelectorAll('input[type=checkbox]')];
    for(const b of boxes)b.checked=state.selected.has(b.value);
    checkAll.checked=boxes.length>0&&boxes.every(b=>b.checked);checkAll.indeterminate=boxes.some(b=>b.checked)&&!checkAll.checked;selected();
   }
   checkAll.onchange=()=>{for(const row of state.rows){if(checkAll.checked){if(state.selected.size<50)state.selected.set(row.id,row)}else state.selected.delete(row.id)}checkSelection()};
   function rowRender(row){
    const trr=el('tr');trr.dataset.reportId=row.id;trr.dataset.selected=String(state.detail===row.id);
    if(!completed){
     const c=el('td'),check=el('input');check.type='checkbox';check.value=row.id;check.setAttribute('aria-label',tr('Select report')+' '+row.fb_number);check.checked=state.selected.has(row.id);
     check.onchange=()=>{if(check.checked&&state.selected.size<50)state.selected.set(row.id,row);else state.selected.delete(row.id);checkSelection()};c.append(check);trr.append(c)
    }
    const d=el('td'),openBtn=btn(row.fb_number,()=>void detailView(row.id),'fb-row-open');openBtn.dataset.reportOpen=row.id;
    d.append(openBtn,el('span',row.description.slice(0,150),'fb-table-summary'),el('small',personLabel(row.reporter_id),'fb-muted'));trr.append(d);
    const status=el('td');status.append(statusBadge(row.status));
    trr.append(status,el('td',tr(modules[reportModule(row)]??'Other')));
    const columns=completed?[tr(categories[row.category]??row.category),row.resolved_at_vn??'—']:[row.priority?.toUpperCase()??'—',personLabel(row.assignee_id)];
    for(const value of columns)trr.append(el('td',value));
    tbody.append(trr)
   }
   function matchesCompletion(row){
    const date=row.resolved_at_vn?.slice(0,10);
    return row.status==='resolved'&&(!values.category||row.category===values.category)&&
     (!values.module||reportModule(row)===values.module)&&
     (!values.from||(date&&date>=values.from))&&(!values.through||(date&&date<=values.through))
   }
   async function load(append=false){
    if(fetching||!valid(e))return;fetching=true;more.disabled=true;
    if(scanStatus){scanError?.remove();scanStatus.textContent=tr('Loading…')}
    try{
     const query=new URLSearchParams({limit:'50'});
     // Match the displayed module, including reports that only have a submitted module.
     const filters=completed?{status:'resolved',category:values.category}:values;
     for(const [k,v] of Object.entries(filters))if(v)query.set(k,v);
     const fetchPage=cursor=>{
      if(cursor)query.set('cursor',cursor);
      return request('/admin/reports?'+query.toString())
     };
     const cursor=append?nextCursor:null;
     const matches=row=>matchesCompletion(row)&&(!append||!visibleIds.has(row.id));
     const r=completed?await matchingReportPage(fetchPage,append?continuation:null,matches,()=>valid(e)):await fetchPage(cursor);
     if(!r||!valid(e))return;
     if(!append){state.rows=[];visibleIds.clear();tbody.replaceChildren();metrics.replaceChildren()}
     if(!completed&&!append){
      const groups=[['All',Object.values(r.counts_by_status).reduce((a,b)=>a+b,0),''],['Received',r.counts_by_status.received??0,'received'],['In progress',r.counts_by_status.in_progress??0,'in_progress'],['Resolved',r.counts_by_status.resolved??0,'resolved']];
      for(const [label,n,key] of groups){const b=btn('',()=>{state.filter.status=key;void open('reports')},'fb-metric');b.append(el('span',tr(label)),el('strong',n));b.setAttribute('aria-pressed',String(state.filter.status===key));metrics.append(b)}
     }
     for(const row of r.items){state.rows.push(row);visibleIds.add(row.id);if(!completed&&state.selected.has(row.id))state.selected.set(row.id,row);rowRender(row)}
     nextCursor=r.next_cursor;continuation=r.continuation;
     more.hidden=!nextCursor;empty.hidden=state.rows.length!==0||(completed&&!!continuation);
     if(scanStatus)scanStatus.textContent=continuation&&!r.items.length?tr('No matches in the pages checked. Load more to continue.'):'';
     if(!completed)checkSelection()
    }catch(err){
     if(valid(e)){
      if(scanStatus)scanStatus.textContent='';
      const retryRow=error(left,err,()=>void load(append));
      if(scanStatus)scanError=retryRow
     }
    }
    finally{fetching=false;more.disabled=false}
   }
   let detailEpoch=0;
   async function detailView(id,listFresh=false){
    const d=++detailEpoch;state.detail=id;cleanUrls(state.urls);right.replaceChildren(el('p',tr('Loading…'),'fb-muted'));
    const detailAlive=()=>valid(e)&&state.detail===id&&d===detailEpoch;
    for(const trr of tbody.children)trr.dataset.selected=String(trr.dataset.reportId===id);
    try{
     const {report:r}=await request('/reports/'+id);if(!detailAlive())return;
     if(completed&&!matchesCompletion(r)){
      if(!listFresh){await open(view);return}
      state.detail=null;right.replaceChildren(el('p',tr('Select report'),'fb-muted'));return
     }
     right.replaceChildren();reportContent(r,right,state.urls,detailAlive);
     const base='/admin/reports/'+id,refresh=async()=>{if(completed){await open(view,id);return}await load(false);if(detailAlive())await detailView(id)};
     const section=(label)=>{const s=el('section');s.append(el('h3',tr(label)));right.append(s);return s};
     const triage=section('Triage'),grid=el('div',null,'fb-grid2');triage.append(grid);
     const category=select(categories,r.category,'Type'),module=select(modules,r.classified_module??r.context?.module,'Module',true),severity=select(severities,r.severity??'','Severity',true),priority=select(priorities,r.priority??'','Priority',true),assignee=select(names(),r.assignee_id??'','Assignee',true),feature=input('text',r.classified_feature??'',80);
     for(const [k,v] of [['Type',category],['Module',module],['Severity',severity],['Priority',priority],['Assignee',assignee],['Feature',feature]])grid.append(field(k,v));
     operation(triage,'Save changes',base,()=>({expected_revision:r.revision,category:category.value,classified_module:module.value||null,classified_feature:feature.value||null,severity:severity.value||null,priority:priority.value||null,assignee_id:assignee.value||null}),refresh,'PATCH');
     const statusSection=section('Change status'),next=select(Object.fromEntries((transitions[r.status]??[]).filter(x=>x!=='resolved'||(r.verified_at&&r.deployed_at&&r.deployed_version)).map(x=>[x,statuses[x]])),null,'Status'),reason=area('',1000,2);if(next.options.length){next.selectedIndex=0;statusSection.append(field('Status',next),field('Reason',reason));reason.placeholder=tr('Change / commit (public when moving to verification)');operation(statusSection,'Change status',base+'/transition',()=>({expected_revision:r.revision,to_status:next.value,reason:reason.value}),refresh)}
     if(r.status==='verification'){const verify=section('Record verification'),note=area(r.verification_note??'',2000,2),summary=area('',2000,2);verify.append(field('Verification note',note),field('Public verification result',summary));operation(verify,'Record verification',base+'/verification',()=>({expected_revision:r.revision,note:note.value,public_summary:summary.value}),refresh)}
     if(r.status==='verification'&&r.verified_at){const deploy=section('Record deployment'),version=input('text',r.deployed_version??'',40),check=area('',2000,3);deploy.append(field('Release version',version),field('Production verification result',check));operation(deploy,'Record deployment',base+'/deployment',()=>({expected_revision:r.revision,deployed_version:version.value,note:check.value}),refresh)}
     const comments=section('Add comment'),visibility=select({public:'Public response',private:'Private note'},'public','Type'),comment=area('',4000,3);
     comments.append(field('Type',visibility),field('Comments',comment));operation(comments,'Add comment',base+'/comments',()=>({visibility:visibility.value,body:comment.value}),refresh);
     if(['received','triage','planned','in_progress','reopened','duplicate'].includes(r.status)){
      const dup=section('Link duplicate'),canonical=select(Object.fromEntries(state.rows.filter(x=>x.id!==id).map(x=>[x.id,x.fb_number+' · '+x.description.slice(0,45)])),r.duplicate_of_id??'','Canonical report',true),why=area('',500,2);
      // Also accepts a canonical report UUID not present in the currently filtered page.
      const manual=input('text','',36);manual.setAttribute('placeholder','UUID');
      dup.append(field('Canonical report',canonical),field('Report number',manual),field('Reason',why));
      operation(dup,'Link duplicate',base+'/duplicate',()=>({expected_revision:r.revision,canonical_report_id:manual.value.trim()||canonical.value,reason:why.value}),refresh)
     }
     const audit=el('details'),summary=el('summary',tr('Audit history'));audit.append(summary);
     for(const entry of r.audit??[]){const pre=el('pre',JSON.stringify({created_at:entry.created_at,actor_id:entry.actor_id,action:entry.action,before:entry.before_json,after:entry.after_json},null,2));audit.append(pre)}right.append(audit)
    }catch(err){if(detailAlive()){right.replaceChildren();error(right,err,()=>void detailView(id))}}
   }
   async function createPackage(){
    if(!state.selected.size)return;
    const dlg=el('dialog',null,'fb-dialog');dlg.setAttribute('aria-label',tr('Create development package'));
    const panel=el('div',null,'fb-dialog-body fb-compose'),title=input('text','',200),priority=select(priorities,'p2','Priority'),lane=select(lanes,'G_integration','Accountable lane'),scope=area('',4000,3),observed=area('',8000,4),steps=area('',8000,3),acceptance=area('',8000,4);
    panel.append(el('h2',tr('Create development package')),el('p',tr('Untrusted evidence. Review before dispatch.'),'fb-muted'),el('p',[...state.selected.values()].map(r=>r.fb_number).join(', '),'fb-muted'));
    for(const [l,i] of [['Title',title],['Priority',priority],['Accountable lane',lane],['Scope summary',scope],['Observed behavior',observed],['Reproduction steps',steps],['Acceptance criteria (one per line)',acceptance]])panel.append(field(l,i));
    const foot=el('div',null,'fb-actions');let pkg=null;
    const cancel=btn('Cancel',()=>dlg.close());foot.append(cancel);
    let attempt=null;const submit=btn('Create development package',()=>void action(panel,submit,async()=>{
     const data={title:title.value,priority:priority.value,accountable_lane:lane.value,scope_summary:scope.value,observed_behavior:observed.value,reproduction_steps:steps.value,acceptance_criteria:acceptance.value.split('\n').map(x=>x.trim()).filter(Boolean),report_ids:[...state.selected.keys()]};
     const serialized=JSON.stringify(data);if(!attempt||attempt.serialized!==serialized)attempt={serialized,key:crypto.randomUUID()};
     pkg=(await request('/admin/packages',{method:'POST',body:data,key:attempt.key})).package
    },async()=>{dlg.close();state.selected.clear();await open('packages',pkg.id)}),'fb-button fb-primary');foot.append(submit);panel.append(foot);dlg.append(panel);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.addEventListener('cancel',ev=>{if(submit.disabled)ev.preventDefault()});dlg.showModal()
   }
   await load();if(valid(e)&&detail)await detailView(detail,true);else if(valid(e))right.append(el('p',tr('Select report'),'fb-muted'))
  }
  async function packages(e,detail){
   const panel=el('div',null,'fb-package-panel');body.append(panel);
   panel.append(el('h3',tr('Development packages')),el('p',tr('Untrusted evidence. Review before dispatch.')+' '+tr('No automatic agent execution.'),'fb-muted'));
   const r=await request('/admin/packages');if(!valid(e))return;
   const list=el('div');panel.append(list);
   if(!r.items.length)list.append(el('p',tr('No development packages.'),'fb-muted'));
   for(const p of r.items){const row=el('div',null,'fb-package-row');row.append(el('span',p.package_code+' · '+p.title),el('span',tr(approval[p.approval_state]??p.approval_state),'fb-status'),btn('Details',()=>void open('packages',p.id)));list.append(row)}
   if(!detail)return;
   const {package:p,reports}=await request('/admin/packages/'+detail);if(!valid(e))return;
   const content=el('section');content.id='fb-package-detail';panel.append(content);content.append(el('h3',p.package_code+' · '+p.title));
   for(const [l,v] of [['Scope summary',p.scope_summary],['Observed behavior',p.observed_behavior],['Reproduction steps',p.reproduction_steps],['Acceptance criteria (one per line)',p.acceptance_criteria?.join('\n')]]){content.append(el('strong',tr(l)),el('p',v??'—','fb-description-text'))}
   for(const rep of reports){const d=el('details');d.append(el('summary',rep.fb_number),el('p',rep.untrusted_description,'fb-description-text'));content.append(d)}
   const stateSelect=select(approval,p.approval_state,'Approval state'),version=input('text',p.release_version??'',40);content.append(field('Approval state',stateSelect),field('Release version',version));
   const refs={};
   const refDefs=[
    ['linked_tasks','Task references',[['id','Reference ID'],['label','Label']]],
    ['linked_patches','Patch references',[['ref','Reference'],['sha256','SHA-256']]],
    ['linked_commits','Commit references',[['sha','Commit SHA'],['repo','Repository']]],
    ['test_evidence','Test evidence',[['name','Test name'],['status','Result'],['ref','Reference']]]
   ];
   for(const [key,label,columns] of refDefs){
    const details=el('details'),summary=el('summary',tr(label)+' · '+(p[key]?.length??0)),list=el('div',null,'fb-ref-list'),rows=[];
    refs[key]=rows;details.append(summary,list);details.open=!!p[key]?.length;
    const updateCount=()=>{summary.textContent=tr(label)+' · '+rows.length};
    function addRow(v={}){
     if(rows.length>=100)return;
     const row=el('div',null,'fb-ref-row'),fields={};for(const [id,caption] of columns){const i=input('text',v[id]??'',200);fields[id]=i;row.append(field(caption,i))}
     const entry={fields,row};rows.push(entry);
     const remove=btn('Remove',()=>{rows.splice(rows.indexOf(entry),1);row.remove();updateCount()});remove.setAttribute('aria-label',tr('Remove')+' '+tr(label));row.append(remove);list.append(row);updateCount()
    }
    for(const v of p[key]??[])addRow(v);
    const add=btn('Add reference',()=>{details.open=true;addRow()},'fb-button fb-ref-add');details.append(add);content.append(details)
   }
   const actions=el('div',null,'fb-actions');
   const save=operation(actions,'Save changes','/admin/packages/'+p.id+'/links',()=>{
    const result={expected_revision:p.revision,approval_state:stateSelect.value,release_version:version.value||null};
    for(const [k,rows] of Object.entries(refs))result[k]=rows.map(({fields})=>Object.fromEntries(Object.entries(fields).map(([f,i])=>[f,i.value.trim()])));return result
   },()=>open('packages',p.id),'PATCH');save.classList.add('fb-primary');
   content.append(actions);
   const exports=el('div',null,'fb-inline');for(const [format,label,ext] of [['json','Export JSON','json'],['md','Export Markdown','md']]){const b=btn(label,()=>void action(content,b,()=>downloadFile('/admin/packages/'+p.id+'/export?format='+format,p.package_code+'.'+ext)));exports.append(b)}actions.prepend(exports)
  }
  function automation(e,access,focusKey){
   const functions={read:'Read reports',progress:'Update progress',read_evidence_images:'View evidence images',link_release:'Link release evidence',complete:'Complete reports'};
   const panel=el('section',null,'fb-package-panel'),header=el('div',null,'fb-inline');
   panel.id='fb-automation-access';panel.setAttribute('aria-label',tr('Automation access'));
   const refresh=btn('Refresh',()=>void open('automation'));
   header.append(el('strong',tr('All automation')));
   panel.append(header);body.replaceChildren(panel);
   if(!access.items.length){
    header.replaceChildren(refresh);panel.append(el('p',tr('No automation configured.'),'fb-muted'));return
   }
   let restore;
   function toggle(name,item){
    const enabled=item?item.enabled:access.enabled;
    const key=item?item.label+'/'+item.scope:'master';
    const control=btn(enabled?'On':'Off',async()=>{
     if(!valid(e)||control.disabled)return;
     const change={revision:access.revision,enabled:!enabled};
     if(item){change.label=item.label;change.scope=item.scope}
     panel.setAttribute('aria-busy','true');notice.textContent=tr('Loading…');
     for(const b of panel.querySelectorAll('button'))b.disabled=true;
     try{
      const next=await request('/admin/automation-access',{method:'PATCH',body:change});
      if(!valid(e))return;
      automation(e,next,key);notice.textContent=tr('Operation completed.')
     }catch(err){
      if(!valid(e))return;
      // A lost response might have committed. Reload before allowing another edit.
      clear();error(body,err,()=>void open('automation'));body.querySelector('button').focus()
     }
    });
    control.dataset.scope=item?.scope??'master';control.setAttribute('role','switch');
    control.setAttribute('aria-label',name);control.setAttribute('aria-checked',String(enabled));
    if(key===focusKey)restore=control;
    return control
   }
   header.append(toggle(tr('All automation')),refresh);
   panel.append(el('p',tr('Changes apply on the next request. Turning automation off preserves individual settings.'),'fb-muted'),
     el('p',tr('Turning access back on does not renew image access or extend expiry.'),'fb-muted'));
   const wrap=el('div',null,'fb-admin-table-wrap'),table=el('table'),head=el('tr'),rows=el('tbody');
   table.setAttribute('aria-label',tr('Automation access'));
   for(const label of ['Service account','Function','Effective access','Expires','Last used','Manual setting']){
    const col=el('th',tr(label));col.scope='col';head.append(col)
   }
   const format=new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium',timeStyle:'long',timeZone:'Asia/Ho_Chi_Minh'});
   const time=value=>{
    const date=new Date(value),node=el('time',format.format(date));
    node.dateTime=date.toISOString();return node
   };
   for(const item of access.items){
    const row=el('tr'),name=tr(functions[item.scope]),account=el('td',item.account),expiry=el('td'),usage=el('td'),setting=el('td');
    row.dataset.effective=String(item.effective);
    account.append(el('div',item.label,'fb-muted'));expiry.append(time(item.expires_at));
    usage.append(item.last_used_at?time(item.last_used_at):tr('Unknown'));
    if(item.last_recorded_at){
     const recorded=el('div',tr('Last recorded change')+' · ','fb-muted');
     recorded.append(time(item.last_recorded_at));usage.append(recorded)
    }
    setting.append(toggle([name,item.account,item.label].join(' · '),item));
    row.append(account,el('td',name),el('td',tr(item.effective?'Enabled':'Disabled')),expiry,usage,setting);rows.append(row)
   }
   const thead=el('thead');thead.append(head);table.append(thead,rows);wrap.append(table);panel.append(wrap);restore?.focus()
  }
  async function roles(e){
   const p=el('div',null,'fb-package-panel');body.append(p);p.append(el('h3',tr('Feedback roles')));
   const r=await request('/admin/roles');if(!valid(e))return;
   if(!r.items.length)p.append(el('p',tr('No assigned feedback roles.'),'fb-muted'));
   for(const x of r.items){const row=el('div',null,'fb-package-row');row.append(el('span',personLabel(x.user_id)+' · '+tr(x.role==='feedback_manager'?'Feedback manager':'Feedback triage')));operation(row,'Revoke','/admin/roles',()=>({action:'revoke',user_id:x.user_id}),()=>open('roles'));p.append(row)}
   const person=select(names(),null,'User ID'),role=select({feedback_triage:'Feedback triage',feedback_manager:'Feedback manager'},'feedback_triage','Feedback roles');
   person.selectedIndex=0;p.append(field('User ID',person),field('Feedback roles',role));operation(p,'Grant','/admin/roles',()=>({action:'grant',user_id:person.value,role:role.value}),()=>open('roles'))
  }
  async function cleanup(e){
   const panel=el('div',null,'fb-package-panel');body.append(panel);panel.append(el('h3',tr('Cleanup expired drafts')));
   const status=el('p',null,'fb-muted');status.setAttribute('role','status');panel.append(status);
   let reviewed=false;const confirm=btn('Confirm cleanup',()=>void action(panel,confirm,async()=>{if(!reviewed)return;const x=await request('/admin/attachments/cleanup-orphans',{method:'POST',body:{dry_run:false,limit:100}});status.textContent=tr('Expired draft images')+' · '+x.deleted_count;reviewed=false},()=>{confirm.dataset.completed='true';confirm.disabled=true}));confirm.disabled=true;
   const dry=btn('Review expired drafts',()=>void action(panel,dry,async()=>{const r=await request('/admin/attachments/cleanup-orphans',{method:'POST',body:{dry_run:true,limit:100}});if(!valid(e))return;status.textContent=tr('Expired draft images')+' · '+r.matched_count+' · '+Math.round((r.candidate_ids?.length||0))+'/'+100;reviewed=r.matched_count>0;delete confirm.dataset.completed;confirm.disabled=!reviewed}));panel.append(dry,confirm)
  }
  void open('reports');
  return release
 }
 window.mountDiceFeedbackAdmin=mount;
 window.disposeDiceFeedbackAdmin=()=>{disposeCurrent?.();disposeCurrent=null};
})();
