import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const source=name=>readFileSync(new URL('../apps/web/'+name,import.meta.url),'utf8');
function element(tag='div',textContent='',className=''){
 return {tag,textContent,className,dataset:{},attrs:{},children:[],setAttribute(key,value){this.attrs[key]=value},
  removeAttribute(key){delete this.attrs[key]},append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=xs},
  addEventListener(){},showModal(){this.open=true},classList:{add(){}},
  querySelectorAll(selector){return this.children.flatMap(child=>[
   ...(child.tag===selector||selector==='[role="tab"]'&&child.attrs.role==='tab'?[child]:[]),...child.querySelectorAll(selector)
  ])}};
}

test('All task dialog names resolve to their unique visible headings',()=>{
 const html=source('index-v018.html');
 for(const id of ['task-manage-dialog','tasks-create-dialog','task-proposal-dialog']){
  const dialog=html.match(new RegExp('<dialog id="'+id+'"[^>]*>(.*?)</dialog>','s'));
  assert.ok(dialog,id);
  const heading=dialog[0].match(/aria-labelledby="([^"]+)"/)?.[1];
  assert.ok(heading,id);
  assert.match(dialog[1],new RegExp('<h2 id="'+heading+'"'));
  assert.equal(html.split('id="'+heading+'"').length-1,1);
 }
});

test('A task subtask label contains only its checkbox and the delete action identifies the child',()=>{
 const script=source('v018/tasks-ui.js');
 const start=script.indexOf('function renderTaskDetail('),end=script.indexOf('async function updateTaskSubtask',start);
 const detail=element('section');
 const row={id:'fixture-task',title:'Fixture',user:'a',revision:1,status:'active',subtasks:[{id:'child',title:'Fixture child'}]};
 const env={document:{createElement:element},$:id=>{assert.equal(id,'tasks-detail');return detail},
  t:x=>x,textNode:(tag,cls,msg)=>element(tag,msg,cls),taskView:{me:{id:'a'}},taskDate(){},taskLabel(){},taskCompletionAllowed:()=>false,
  renderTaskAssignment(){},renderTaskManagement(){},taskButton:label=>element('button',label),api:async()=>({rows:[]})};
 const render=runInNewContext(script.slice(start,end)+'\nrenderTaskDetail',env);
 render(row);
 const sub=detail.children.find(x=>x.className==='task-subtask');
 assert.equal(sub.children[0].querySelectorAll('input').length,1);
 assert.equal(sub.children[0].querySelectorAll('button').length,0);
 assert.equal(sub.children[1].attrs['aria-label'],'Delete subtask: Fixture child');
 render({...row,source_restricted:true});
 assert.equal(detail.children.some(x=>x.className==='task-subtask'),false);
});

test('Mail dialog names survive denied reads, and the current button uses valid semantics',async()=>{
 const script=source('mail/mail-ui.js').replace(/^export /gm,'');
 const root=element();
 const ui=runInNewContext(script+'\n({openSharedMailViewer,mailDialog})',{document:{createElement:element}});
 const bad=await ui.openSharedMailViewer(root,{api:async()=>{throw Error('Fixture denial')},targetId:'restricted',locale:'ko'});
 const good=await ui.openSharedMailViewer(root,{api:async()=>({subject:'Fixture allowed'}),targetId:'allowed',locale:'vi'});
 assert.equal(bad.attrs['aria-label'],'공유된 이메일');
 assert.equal(bad.children[0].textContent,'사용할 수 없음');
 assert.equal(good.attrs['aria-label'],'Thư đã chia sẻ');
 assert.equal(good.children[0].children[0].textContent,'Fixture allowed');
 assert.equal(ui.mailDialog('Fixture filtered menu').attrs['aria-label'],'Fixture filtered menu');

 const start=script.indexOf(' let listFocusId='),end=script.indexOf(" list.addEventListener('keydown'",start);
 const list=element('section');
 const draw=runInNewContext(script.slice(start,end)+'\ndrawRows',{
  list,folder:'inbox',selected:'one',options:{threadMode:'separate'},listCursor:null,t:{},
  renderedRows:[{id:'one',subject:'Fixture one',isRead:true},{id:'two',subject:'Fixture two',isRead:true}],
  document:{activeElement:null},node:element,button:(s,fn,cls)=>element('button',s,cls),stamp:()=>'',locale:'en'
 });
 list.contains=()=>false;draw();
 assert.deepEqual(list.children.map(x=>x.attrs['aria-current']),['true','false']);
 assert.ok(list.children.every(x=>!('aria-selected' in x.attrs)));
});

test('Meetings tabs support vertical keyboard navigation and discard obsolete device replies',async()=>{
 const script=source('v018/meeting-ui.js');
 const start=script.indexOf(' let settingsRequest='),end=script.indexOf(' function renderRing()',start);
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)};
 const nav=get('mtg-settings-nav'),dialog={open:false,showModal(){this.open=true}},requests=[],focus=[];
 for(const kind of ['general','audio','video']){
  const tab=element('button');tab.id='mtg-settings-tab-'+kind;tab.dataset.tab=kind;tab.attrs.role='tab';
  tab.focus=()=>focus.push(kind);nodes.set(tab.id,tab);nav.append(tab);
 }
 const selected=()=>nav.children.find(tab=>tab.attrs['aria-selected']==='true')?.dataset.tab;
 const area=get('mtg-home-devices');
 const ui=runInNewContext(script.slice(start,end)+'\n({openHomeSettings,handleMeetingSettingsTabKey,settingsTab})',{
  $m:get,deviceDialog:dialog,person:{id:'fixture'},token:'synthetic',el:element,tr:x=>x,
  devices:pending=>new Promise((resolve,reject)=>requests.push({pending,resolve,reject}))
 });
 const audio=ui.openHomeSettings('audio');
 assert.equal(selected(),'audio');assert.equal(focus.at(-1),'audio');assert.equal(area.attrs['aria-busy'],'true');
 function key(key){ui.handleMeetingSettingsTabKey({key,currentTarget:nav,target:nav.children.find(x=>x.dataset.tab===selected()),preventDefault(){}})}
 key('End');
 assert.equal(selected(),'video');
 assert.equal(get('mtg-settings-content').attrs['aria-labelledby'],'mtg-settings-tab-video');
 function fulfill(i,kind){const label=element('label');label.dataset.deviceKind=kind;requests[i].pending.append(label);requests[i].resolve()}
 fulfill(1,'videoinput');await new Promise(resolve=>setImmediate(resolve));
 fulfill(0,'audioinput');await audio;
 assert.deepEqual(area.children.map(x=>x.dataset.deviceKind),['videoinput']);
 assert.deepEqual(nav.children.map(x=>x.tabIndex),[-1,-1,0]);
 key('Home');
 assert.equal(selected(),'general');assert.equal(area.hidden,true);
 const failed=ui.settingsTab('audio');requests[2].reject(Error('Device access denied'));await failed;
 assert.equal(area.children[0].attrs.role,'alert');
 const stale=ui.settingsTab('video');dialog.open=false;fulfill(3,'videoinput');await stale;
 assert.equal(area.children.length,0);
});

test('The compact Mail filter keeps the visible name and count in all three locales',()=>{
 const script=source('mail/mail-ui.js');
 const start=script.indexOf(' function updateAdvanced()'),end=script.indexOf(' const grid=',start);
 for(const [locale,visible] of Object.entries({en:'Filter',ko:'필터',vi:'Lọc'})){
  const advancedButton=element('button');
  runInNewContext(script.slice(start,end)+'\nupdateAdvanced()',{
   activeAdvanced:()=>2,advancedCopy:{title:'Fixture advanced title'},advancedButton,onOpenSettings(){},
   w2:(en,ko,vi)=>({en,ko,vi})[locale],folder:'inbox',mailbox:'fixture'
  });
  assert.equal(advancedButton.textContent,visible+' (2)');
  assert.equal(advancedButton.attrs['aria-label'],advancedButton.textContent);
 }
});
