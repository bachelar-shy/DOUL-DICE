import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../apps/web/v018/'+name,import.meta.url),'utf8');
const actions=read('actions-ui.js'),workspace=read('workspace-ui.js'),social=read('social.js');
function element(){return {dataset:{},children:[],className:'',textContent:'',classList:{toggle(){},add(){},remove(){}},replaceChildren(...xs){this.children=xs},append(...xs){this.children.push(...xs)},setAttribute(){},focus(){}}}
function harness({bounded=true,visit=true,pins=[],flags=[],hidden=[],recalled=[],resident=[]}={}){
 const els=new Map(['pins-list','flags-list','pins-toggle','flags-toggle'].map(id=>[id,element()]));
 const calls=[],jumps=[];let allowed=true;
 const doc={createElement:element,createTextNode:text=>({textContent:text}),querySelector:()=>({classList:{add(){}}})};
 const env={document:doc,window:{},$id:null,$:id=>els.get(id)||element(),
  room:'r',generation:1,sidePanel:'pins',socialView:{pins,flags,hidden,recalled},rendered:new Map(),
  windowVisit:visit?{}:null,boundedEntryEnabled:()=>bounded,uiLanguage:()=> 'en',t:(s,args)=>args?s.replace('{name}',args.name):s,
  textNode:(tag,cls,text)=>Object.assign(element(),{tag,className:cls,textContent:text}),dateLabel:()=> 'date',
  jumpToMessage:(r,id)=>jumps.push([r,id]),toggleMessagePin:(id,active)=>calls.push(['pin',id,active]),
  toggleFlag:(id,active)=>calls.push(['flag',id,active]),iconButton(){},
  api:async(path,method,data)=>calls.push([path,method,data]),messagePath:(id,action,r)=>`/api/rooms/${r}/messages/${id}/${action}`,
  refreshSocial:async()=>{},closeSidePanel(){},notify(){},
 };
 env.availableItem=id=>{if(!allowed)return null;const x=env.rendered.get(id);return x&&!x.m.hidden&&!x.m.recalled?x:null};
 const api=runInNewContext(social+'\n'+actions+'\n'+workspace+'\nsocialView='+JSON.stringify({pins,flags,hidden,recalled})+';({updatePinUI,updateFlags,setSocial(v){socialView=v;socialIndexCache=null},setRendered(v){rendered.clear();for(const x of v)rendered.set(x.m.id,x)}})',env);
 return {api,env,els,calls,jumps,allow(v){allowed=v},setSocial(v){api.setSocial(v)},close(){env.windowVisit=null;env.sidePanel='pins';els.get('pins-list').dataset.fingerprint='';api.updatePinUI();env.sidePanel='flags';els.get('flags-list').dataset.fingerprint='';api.updateFlags()},showFlags(){env.sidePanel='flags';els.get('flags-list').dataset.fingerprint='';api.updateFlags()},showPins(){env.sidePanel='pins';els.get('pins-list').dataset.fingerprint='';api.updatePinUI()}};
}
const resident=(id,text)=>({m:{id,text,sender_name:'Resident',created_at:0,revision:1}});

test('B2.4 lists authorized nonresident pins and flags as neutral rows in server order without cached body disclosure',()=>{
 const h=harness({pins:[{message_id:'a',pinned_by:'A'},{message_id:'b',pinned_by:'B'}],flags:[{message_id:'c'},{message_id:'d'}],resident:[resident('b','visible body')]});
 h.api.setRendered([resident('b','visible body')]);
 h.api.updatePinUI();h.showPins();h.showFlags();
 const pins=h.els.get('pins-list').children,flags=h.els.get('flags-list').children;
 assert.deepEqual(pins.map(x=>x.children[0].children.map(y=>y.textContent).join('')),['Message is outside the loaded windowPinned by A','Resident · datevisible bodyPinned by B']);
 assert.deepEqual(flags.map(x=>x.children[0].children.map(y=>y.textContent).join('')),['Message is outside the loaded window','Message is outside the loaded window']);
 assert.equal(JSON.stringify([pins,flags]).includes('STALE SECRET'),false);
 pins[0].children[0].onclick();flags[0].children[0].onclick();assert.deepEqual(h.jumps,[['r','a'],['r','c']]);
});

test('hidden and recalled markers disappear on authoritative social updates; empty room reports empty',()=>{
 const h=harness({pins:[{message_id:'hidden'},{message_id:'recalled'},{message_id:'ok'}],flags:[{message_id:'hidden'},{message_id:'recalled'},{message_id:'ok'}]});
 h.api.updatePinUI();h.showPins();h.showFlags();assert.equal(h.els.get('pins-list').children.length,3);
 h.setSocial({pins:[{message_id:'hidden'},{message_id:'recalled'},{message_id:'ok'}],flags:[{message_id:'hidden'},{message_id:'recalled'},{message_id:'ok'}],hidden:['hidden'],recalled:['recalled']});h.showPins();h.showFlags();
 assert.deepEqual(h.els.get('pins-list').children.map(x=>x.children[0].children.map(y=>y.textContent).join('')),['Message is outside the loaded windowPinned by undefined']);
 assert.equal(h.els.get('flags-list').children.length,1);
 h.setSocial({pins:[],flags:[],hidden:[],recalled:[]});h.showPins();h.showFlags();
 assert.equal(h.els.get('pins-list').children[0].textContent,'No pinned messages');assert.equal(h.els.get('flags-list').children[0].textContent,'No important messages');
});

test('visit teardown, logout or ACL close clears nonresident rows; bounded false preserves legacy omission',()=>{
 const h=harness({pins:[{message_id:'x'}],flags:[{message_id:'x'}]});h.api.updatePinUI();h.api.updateFlags();assert.equal(h.els.get('pins-list').children.length,1);
 h.close();assert.equal(h.els.get('pins-list').children.length,0);assert.equal(h.els.get('flags-list').children.length,0);
 const legacy=harness({bounded:false,pins:[{message_id:'x'}],flags:[{message_id:'x'}]});legacy.api.updatePinUI();legacy.showFlags();
 assert.equal(legacy.els.get('pins-list').children.length,0);assert.equal(legacy.els.get('flags-list').children.length,0);
});

test('listed nonresident IDs retain remove controls and use existing server action paths',async()=>{
 const h=harness({pins:[{message_id:'pin'}],flags:[{message_id:'flag'}]});h.showPins();h.showFlags();h.showPins();
 h.els.get('pins-list').children[0].children[1].onclick();h.showFlags();h.els.get('flags-list').children[0].children[1].onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(JSON.parse(JSON.stringify(h.calls.slice(0,2))),[['/api/rooms/r/messages/pin/pin','POST',{active:false}],['/api/rooms/r/messages/flag/flag','POST',{active:false}]]);
});
