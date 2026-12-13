import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=['shell','profile-ui'].map(name=>readFileSync(new URL('../apps/web/v018/'+name+'.js',import.meta.url),'utf8')).join('\n');
const viewer={id:'viewer',name:'Fixture viewer'};
const contact={id:'contact',name:'Fixture contact',job_title:'Fixture role',bio:'Fixture private bio',department_id:'group',avatar_updated_at:null};
const department={id:'group',name:'Fixture group'};
const result=(profile=contact)=>({self:viewer,people:profile?[profile]:[],departments:[department],starred_contact_ids:[]});
function setup(api){
 let dialog,restored=false;
 const controls={app:{dataset:{nav:'contacts'}},'contact-directory':{scrollTop:17,querySelectorAll:()=>[]},'directory-title':{focus(){restored=true}}};
 const element=()=>({
  dataset:{},classList:{add(){}},children:[],setAttribute(){},append(...children){this.children.push(...children)},prepend(){},
  addEventListener(type,fn){this[type+'Event']=fn},close(){this.open=false;this.closeEvent?.()},remove(){this.children=[]},focus(){},showModal(){this.open=true}
 });
 const env={api,person:viewer,document:{documentElement:{dataset:{}},createElement:element,querySelector:()=>dialog?.open?dialog:null,
  querySelectorAll:()=>[],body:{append(el){dialog=el}}},$:id=>controls[id],makeAvatar:element,icon:element,t:x=>x,
 textNode:(tag,cls,value)=>Object.assign(element(),{value})};
 const ui=runInNewContext(code+`
   renderDirectoryUI=()=>{};
   organizationDirectory.mounted=true;extendedProfiles=true;
   ({receive:acceptProfileDirectory,refresh:requestProfileDirectory,update:refreshProfileDirectory,actor(value){person=value},
     open(contact,dept){openDirectoryProfile(contact,dept,{dataset:{directoryTarget:'profile:contact'}})},
     people:()=>organizationDirectory.people})
 `,env);
 return {ui,dialog:()=>dialog,restored:()=>restored};
}
test('Directory refresh removes open privileged content and stale actions when the projection narrows',async()=>{
 const requests=[];
 const f=setup(async path=>{requests.push(path);return result({...contact,job_title:'',bio:''})});
 f.ui.receive(result());
 f.ui.open(contact,department);
 const old=f.dialog(),message=old.children[2].children.at(-1);
 assert.equal(old.open,true);
 await f.ui.refresh();
 assert.equal(old.open,false);
 assert.deepEqual(old.children,[]);
 assert.equal(f.restored(),true);
 message.onclick();
 assert.deepEqual(requests,['/api/directory']);
 assert.equal(f.ui.people()[0].bio,'');
});
test('Directory denial clears open content and an older session response cannot repaint it',async()=>{
 let complete;let calls=0;
 const f=setup(()=>++calls===1?new Promise(resolve=>{complete=resolve}):Promise.reject(Object.assign(Error('Denied'),{status:403})));
 f.ui.receive(result());f.ui.open(contact,department);
 const older=f.ui.refresh();
 f.ui.actor({...viewer});
 await assert.rejects(f.ui.refresh(),{status:403});
 complete(result());
 await older;
 assert.equal(f.dialog().open,false);
 assert.equal(f.ui.people().length,0);
});

test('An update during a pending directory read rechecks before accepting the old projection',async()=>{
 let complete;
 const responses=[
  ()=>new Promise(resolve=>{complete=resolve}),
  ()=>Promise.resolve(result(null))
 ];
 const f=setup(()=>responses.shift()());
 f.ui.receive(result());f.ui.open(contact,department);
 const older=f.ui.refresh(),update=f.ui.update();
 complete(result());
 await older;await update;
 assert.equal(responses.length,0);
 assert.equal(f.dialog().open,false);
 assert.equal(f.ui.people().length,0);
});
