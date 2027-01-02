import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../apps/web/v018/actions-ui.js',import.meta.url),'utf8');
const i18nSource=await readFile(new URL('../apps/web/v018/i18n.js',import.meta.url),'utf8');
const context={};
vm.runInNewContext(source+'\nglobalThis.__projectLinkTest={managedProjectChoices,canOfferProjectMessageLink,projectMessageLinkPayload};',context,{filename:'v018/actions-ui.js'});
const policy=context.__projectLinkTest;
const local=value=>JSON.parse(JSON.stringify(value));
const actor='synthetic-manager',project={id:'synthetic-project',code:'SYN-1',name:'Synthetic project',role:'manager',archived_at:null};
const message={id:'synthetic-message',room_id:'synthetic-direct-room',sender_id:actor,revision:2};

test('project chooser accepts only active manager memberships from the authorized catalog',()=>{
 const projects=policy.managedProjectChoices({contract_version:1,projects:[
  project,{...project,id:'member',role:'member'},{...project,id:'archived',archived_at:'2027-01-01T00:00:00.000Z'},
  {id:'malformed',name:'No role'},
 ]});
 assert.deepEqual(local(projects.map(p=>p.id)),['synthetic-project']);
 assert.deepEqual(local(policy.managedProjectChoices({contract_version:2,projects:[project]})),[]);
});

test('native message action is offered only for the current actor own accessible message',()=>{
 assert.equal(policy.canOfferProjectMessageLink(message,actor),true);
 assert.equal(policy.canOfferProjectMessageLink(message,'another-person'),false);
 assert.equal(policy.canOfferProjectMessageLink({...message,recalled:true},actor),false);
 assert.equal(policy.canOfferProjectMessageLink({...message,typed_card_kind:'task'},actor),false);
 assert.equal(policy.canOfferProjectMessageLink({...message,forwarded:{kind:'combined'}},actor),false);
});

test('new message relation uses exact native source revision and initial expected revision',()=>{
 const body=policy.projectMessageLinkPayload({actorId:actor,message,project,existing:{link:null},reason:'Synthetic file supports this project review'});
 assert.deepEqual(local(body),{kind:'message',room_id:message.room_id,message_id:message.id,source_revision:2,active:true,expected_revision:0,reason:'Synthetic file supports this project review'});
});

test('message/project/reason negative cases fail closed before a request can be formed',()=>{
 for(const input of [
  {actorId:'other-actor',message,project,existing:{link:null},reason:'Synthetic reason'},
  {actorId:actor,message,project:{...project,role:'member'},existing:{link:null},reason:'Synthetic reason'},
  {actorId:actor,message,project:{...project,name:''},existing:{link:null},reason:'Synthetic reason'},
  {actorId:actor,message,project:{...project,archived_at:'2027-01-01T00:00:00.000Z'},existing:{link:null},reason:'Synthetic reason'},
  {actorId:actor,message,project,existing:{link:null},reason:'   '},
  {actorId:actor,message:{...message,revision:-1},project,existing:{link:null},reason:'Synthetic reason'},
  {actorId:actor,message,project,existing:{},reason:'Synthetic reason'},
  {actorId:actor,message,project,existing:{link:{id:'bad',active:true,revision:'2',source_revision:2}},reason:'Synthetic reason'},
 ])assert.throws(()=>policy.projectMessageLinkPayload(input));
});

test('inactive relation reactivation carries the latest optimistic revision; unchanged active link is a no-op',()=>{
 const body=policy.projectMessageLinkPayload({actorId:actor,message,project,existing:{link:{id:'synthetic-link',active:false,revision:4,source_revision:2}},reason:'Synthetic reactivation'});
 assert.equal(body.expected_revision,4);assert.equal(body.active,true);assert.equal(body.source_revision,2);
 assert.equal(policy.projectMessageLinkPayload({actorId:actor,message,project,existing:{link:{id:'synthetic-link',active:true,revision:5,source_revision:2}},reason:'Already linked'}),null);
});

test('project-link labels resolve in English, Korean and Vietnamese',()=>{
 const translate=(locale,key)=>{
  const ctx={localStorage:{getItem:k=>k==='dice.ui.language'?locale:'light'},navigator:{language:locale},matchMedia:()=>({matches:false,addEventListener(){}}),document:{documentElement:{dataset:{}}}};
  vm.runInNewContext(i18nSource+'\nglobalThis.__translate=t;',ctx,{filename:'v018/i18n.js'});return ctx.__translate(key)
 };
 for(const key of ['Link to project','Link this message to a project','Project','Reason for linking','Link message','Cancel']){
  assert.equal(translate('en',key),key);assert.notEqual(translate('ko',key),key);assert.notEqual(translate('vi',key),key)
 }
});

// Execute the actual dialog submit/cancel handler in a minimal DOM fixture.
function dialogFixture(){
 const calls=[],nodes=[];let resolvePreflight;let preflight=new Promise(resolve=>{resolvePreflight=resolve});
 class Element{constructor(tag){this.tag=tag;this.children=[];this.events={};this.open=false;this.value='';this.disabled=false;nodes.push(this)}setAttribute(){}append(...xs){this.children.push(...xs)}addEventListener(k,f){this.events[k]=f}focus(){}showModal(){this.open=true}close(){this.open=false;this.events.close?.()}remove(){this.removed=true}}
 const doc={body:new Element('body'),createElement:tag=>new Element(tag)};
 const ctx={document:doc,URLSearchParams,Option:class{constructor(text,value){this.text=text;this.value=value}},textNode:(tag,_class,text)=>Object.assign(new Element(tag),{textContent:text}),t:x=>x,person:{id:actor},room:message.room_id,generation:7,availableItem:()=>({m:message}),sharingRestricted:()=>false,notify:()=>{},api:async(path,method,payload)=>{calls.push({path,method:method??'GET',payload});if(path==='/api/projects')return {contract_version:1,projects:[project]};if(method==='POST')return {link:{id:'synthetic-link',active:true,revision:1,source_revision:2}};if(calls.some(c=>c.method==='POST'))return {link:{id:'synthetic-link',active:true,revision:1,source_revision:2}};return preflight}};
 vm.runInNewContext(source+'\nglobalThis.__openProjectMessageLink=openProjectMessageLink;',ctx,{filename:'v018/actions-ui.js'});
 return {ctx,calls,nodes,resolvePreflight,async open(){await ctx.__openProjectMessageLink(message.id);const dlg=nodes.find(n=>n.tag==='dialog'&&n.open);const form=dlg.children[0];nodes.find(n=>n.tag==='select').value=project.id;nodes.find(n=>n.tag==='textarea').value='Synthetic link reason';return {dlg,form}}};
}
test('Escape while awaiting native relation preflight cancels without posting',async()=>{
 const f=dialogFixture(),{dlg,form}=await f.open();const submission=form.events.submit({preventDefault(){}});assert.equal(f.calls.length,2);dlg.events.cancel({preventDefault(){}});assert.equal(dlg.open,false);f.resolvePreflight({link:null});await submission;assert.equal(f.calls.filter(c=>c.method==='POST').length,0);
});
test('open dialog performs one native link POST after fresh preflight and confirms readback',async()=>{
 const f=dialogFixture(),{dlg,form}=await f.open();const submission=form.events.submit({preventDefault(){}});f.resolvePreflight({link:null});await submission;assert.equal(dlg.open,true);assert.equal(f.calls.filter(c=>c.method==='POST').length,1);assert.deepEqual(local(f.calls.find(c=>c.method==='POST').payload),{kind:'message',room_id:message.room_id,message_id:message.id,source_revision:2,active:true,expected_revision:0,reason:'Synthetic link reason'});
});
