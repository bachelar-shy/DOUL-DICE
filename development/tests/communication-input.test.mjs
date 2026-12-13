import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {envelope} from '../services/mail/validation.mjs';
import {parseViewQuery} from '../services/tasks/view-query.mjs';
const ui=name=>readFileSync(new URL('../apps/web/v018/'+name+'.js',import.meta.url),'utf8');
test('draft envelope separates valid fields and rejects bad recipients, repeats and multiline subjects',()=>{
 const good={to:['a@example.test'],cc:['b@example.test'],bcc:['c@example.test'],subject:'fixture 1'};
 assert.deepEqual(envelope(good),good);
 for(const invalid of [{to:['invalid']},{cc:['A@example.test']},{bcc:['c@example.test\nX: 1']},{subject:'a\nb'}])
  assert.throws(()=>envelope({...good,...invalid}),{status:400});
});
test('Task query retains title sort and scopes Custom to My tasks',()=>{
 assert.equal(parseViewQuery(new URLSearchParams('scope=all&sort=title')).sort,'title');
 assert.equal(parseViewQuery(new URLSearchParams('scope=all&sort=custom')).sort,'custom');
 assert.throws(()=>parseViewQuery(new URLSearchParams('scope=assigned-by&sort=custom')),{status:400});
});
// Synthetic DOM doubles exercise application handlers only. No claims about browser layout or real focus.
function mention(){
 const target={user_id:'demo-b',name:'Bình'},listeners={};
 const control=()=>({children:[],attributes:{},classList:{add(){},remove(){}},
  setAttribute(key,value){this.attributes[key]=value},removeAttribute(key){delete this.attributes[key]},
  append(...a){this.children.push(...a)},replaceChildren(){this.children=[]},scrollIntoView(){}});
 const picker=control(),options=control(),toggle=control(),empty=control(),input=Object.assign(control(),{value:'📎 @Bi',maxLength:4000,selectionStart:6,selectionEnd:6,
  addEventListener(k,fn){listeners[k]=fn},focus(){this.focused=true},dispatchEvent(e){listeners[e.type](e)},
  setRangeText(s,a,b,mode){assert.equal(mode,'end');this.value=this.value.slice(0,a)+s+this.value.slice(b);this.selectionStart=this.selectionEnd=a+s.length}});
 const context={document:{addEventListener(){},createElement:control},Event,room:'general',generation:1,queued:{},sending:false,person:{id:'me'},readers:[{user_id:'me',name:'Bi'},target],
  textNode:control,makeAvatar:control,t:s=>s,$:id=>({text:input,'mention-picker':picker,'mention-options':options,'mention-toggle':toggle,'mention-empty':empty}[id])};
 const api=runInNewContext(ui('mention-ui')+'\ninitMentionUI();updateMentionPicker();({mentionIds,mentionSpans,openMentionPicker})',context);
 const key=(key,options={})=>{const event={key,...options,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true}};
  listeners.keydown(event);return event};
 return {input,context,api,key,options,toggle,empty,listeners};
}
test('scoped @Bi selection, ArrowDown and Enter preserve UTF-16 offsets; edits invalidate tokens',()=>{
 const {input,api,key,options,toggle}=mention();assert.equal(options.children.length,1);
 assert.equal(input.attributes['aria-expanded'],undefined);
 assert.equal(toggle.attributes['aria-expanded'],'true');
 assert.equal(input.attributes['aria-activedescendant'],options.children[0].id);
 assert.equal(options.children[0].attributes.role,'option');
 assert.equal(options.children[0].attributes['aria-selected'],'true');
 assert.equal(options.children[0].tabIndex,-1);
 assert.equal(api.mentionIds(input.value,'general').length,0);
 assert.ok(key('ArrowDown').stopped);
 assert.ok(key('Enter').stopped);
 assert.equal(toggle.attributes['aria-expanded'],'false');
 assert.equal(input.attributes['aria-activedescendant'],undefined);
 assert.equal(input.value,'📎 @Bình ');assert.equal(input.selectionStart,9);
 assert.deepEqual(structuredClone(api.mentionSpans(input.value,'general')),[{user_id:'demo-b',label:'@Bình',start:3,end:8}]);
 input.value='📎 @Bina ';assert.equal(api.mentionIds(input.value,'general').length,0);
});
test('Escape, room changes and removal from readers block a pending mention',()=>{
 for(const change of ['Escape','room','removed']){
  const {input,context,key}=mention();
  if(change==='Escape')key('Escape');else if(change==='room')context.generation++;else context.readers=[];
  key('Enter');assert.equal(input.value,'📎 @Bi');
 }
});
test('Mention disclosure focuses the composer; IME and empty search preserve valid popup state',()=>{
 const {input,key,api,options,toggle,empty,listeners}=mention();
 key('Escape');
 assert.equal(toggle.attributes['aria-expanded'],'false');
 api.openMentionPicker();
 assert.equal(input.focused,true);
 assert.equal(toggle.attributes['aria-expanded'],'true');
 assert.equal(key('Enter',{isComposing:true}).stopped,undefined);
 listeners.compositionstart();
 assert.equal(toggle.attributes['aria-expanded'],'false');
 input.value='@no-match';input.selectionStart=input.selectionEnd=input.value.length;
 listeners.compositionend();
 assert.equal(options.hidden,true);
 assert.equal(empty.textContent,'No matching members');
 assert.equal(input.attributes['aria-activedescendant'],undefined);
 assert.ok(key('Enter').stopped);
 assert.equal(input.value,'@no-match');
 assert.equal(toggle.attributes['aria-expanded'],'false');
});
test('format range survives toggling and returns to unformatted text without modifying bytes',()=>{
 const input={value:'📎 한글',selectionStart:3,selectionEnd:5,focus(){},setSelectionRange(a,b){assert.deepEqual([a,b],[3,5])}};
 const api=runInNewContext(ui('format-ui')+'\nshowFormat=()=>{};({applyFormat,formatPayload})',{room:'self',queued:{},sending:false,$:()=>input,saveDrafts(){}});
 api.applyFormat('bold');assert.deepEqual(structuredClone(api.formatPayload()),[{style:'bold',start:3,end:5}]);
 api.applyFormat('bold');assert.equal(api.formatPayload().length,0);assert.equal(input.value,'📎 한글');
});
test('Board lifecycle commands exclude same-column rank changes and restricted rows',()=>{
 const source=ui('tasks-ui');
 const {taskBoardColumn:column,taskBoardMoveAction:move}=runInNewContext(
  source.slice(source.indexOf('function taskBoardColumn('),source.indexOf('function moveTaskBoard('))+';({taskBoardColumn,taskBoardMoveAction})',
  {taskView:{me:{id:'demo'}},taskBusy:false,taskEditing:()=>false});
 const row={id:'sample',user:'demo',revision:4,status:'active'};
 assert.deepEqual([row,{...row,display_status:'overdue'},{...row,status:'hold'},{...row,status:'done'}].map(column),['active','overdue','hold','done']);
 assert.equal(move(row,'active'),null);assert.equal(move(row,'hold'),'hold');assert.equal(move({...row,status:'hold'},'active'),'resume');
 for(const patch of [{revision:null},{user:'other'},{source_restricted:true},{project_archived:true},{deleted_at:'today'}])assert.equal(move({...row,...patch},'hold'),null);
});
test('department return selects the originating row; missing row falls back to title',()=>{
 const source=ui('shell'),directory={},focused=[];
 const button=id=>({dataset:{department:id},focus(){focused.push(id)}});
 const controls={'contact-directory':{scrollTop:230,querySelectorAll:()=>['1','2','3','4','5'].map(button)},'directory-title':button('title'),'contact-filter':{value:'prior'}};
 const select=runInNewContext(source.slice(source.indexOf('function chooseContactDepartment('),source.indexOf('function refreshOpenOrganizationContacts('))+';chooseContactDepartment',
  {organizationDirectory:directory,$:id=>controls[id],renderDirectoryUI(){}});
 select('2');assert.equal(directory.selected,'2');assert.equal(controls['contact-filter'].value,'');
 select(null,'2');select(null,'removed');assert.deepEqual(focused,['title','2','title']);assert.equal(controls['contact-directory'].scrollTop,0);
});
