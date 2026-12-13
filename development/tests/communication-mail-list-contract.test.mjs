import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';

const mailbox='00000000-0000-4000-8000-000000000001';
test('Mail search scopes sender filtering and paging to the authorized mailbox query',async()=>{
 const owner='fixture-owner',queries=[];
 const ids=[11,12,13].map(n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'));
 const rows=ids.map((id,i)=>({id,mailbox_id:mailbox,version:1,body_text:'Fixture',folder:'inbox',
  subject:i<2?'Alpha':'Beta',sender_address:i?'b@example.test':'a@example.test',received_cursor:'2026-12-13T00:00:00.000000Z'}));
 const c={release(){},async query(sql,args=[]){
  if(/^(BEGIN|COMMIT|ROLLBACK)/.test(sql))return {rows:[]};
  if(sql.includes('employee_profiles'))return {rows:[{}]};
  if(sql.includes('FROM dice_mail.mailboxes'))return {rows:[{id:mailbox,owner_id:owner,state:'active'}]};
  if(sql.includes('mailbox_grants'))return {rows:[]};
  assert.match(sql,/m\.mailbox_id=\$1/);
  assert.match(sql,/strpos\(lower\(v\.subject\),lower\(\$3\)\)/);
  assert.match(sql,/ORDER BY m\.received_at DESC,m\.id LIMIT \$5/);
  queries.push(args);
  const [box,folder,q,,,,sender]=args;
  assert.equal(box,mailbox);assert.equal(folder,'inbox');
  if(sender)assert.match(sql,/lower\(v\.sender_address\)=\$7/);
  return {rows:rows.filter(r=>(!q||r.subject.toLowerCase().includes(q.toLowerCase()))&&(!sender||r.sender_address===sender))};
 }};
 const mail=createPostgresMail({connect:async()=>c});
 assert.deepEqual((await mail.listMessages(owner,mailbox,{query:'Alpha'})).messages.map(m=>m.id),ids.slice(0,2));
 assert.deepEqual((await mail.listMessages(owner,mailbox,{query:'Alpha',from:'A@example.test'})).messages.map(m=>m.id),[ids[0]]);
 assert.deepEqual((await mail.listMessages(owner,mailbox,{})).messages.map(m=>m.id),ids);
 assert.deepEqual((await mail.listMessages(owner,mailbox,{query:'absent'})).messages,[]);
 const first=await mail.listMessages(owner,mailbox,{query:'Alpha',limit:1});
 assert.ok(first.nextCursor);
 await assert.rejects(mail.listMessages(owner,mailbox,{query:'Beta',after:first.nextCursor}),{status:400});
 await assert.rejects(mail.listMessages('fixture-outsider',mailbox,{query:'Alpha'}),{status:404});
 assert.equal(queries.length,5);
});

test('Mail thread grouping uses actual thread IDs and retains keyboard focus by message ID',()=>{
 const source=readFileSync(new URL('../apps/web/mail/mail-ui.js',import.meta.url),'utf8');
 const start=source.indexOf(' let listFocusId='),end=source.indexOf(" list.addEventListener('keydown'",start);
 const document={activeElement:null};
 function node(tag,text,className){
  const el={tag,text,className,dataset:{},children:[],focus(){document.activeElement=this},setAttribute(){},
   contains(other){return this===other||this.children.some(e=>e.contains(other))},
   matches(selector){return selector==='.'+className},append(...nodes){this.children.push(...nodes)},replaceChildren(){this.children=[]},
   querySelectorAll(selector){return this.children.flatMap(e=>[...(e.matches(selector)?[e]:[]),...e.querySelectorAll(selector)])}};
  return el;
 }
 const list=node('section'),listCopy={partial:'Loaded messages only',group:'Conversation'};
 const options={threadMode:'group'},renderedRows=[
  {id:'first',threadId:'same-thread',subject:'Alpha',isRead:true},
  {id:'unrelated',threadId:'other-thread',subject:'Alpha',isRead:true},
  {id:'related',threadId:'same-thread',subject:'Alpha',isRead:true}
 ];
 const draw=runInNewContext(source.slice(start,end)+'\ndrawRows',{
  document,list,listCopy,options,renderedRows,folder:'inbox',selected:'related',listCursor:null,
  node,button:(text,action,cls)=>node('button',text,cls),stamp:()=>'',locale:'en',t:{}
 });
 draw();
 const groups=list.querySelectorAll('.dm-thread-group');
 const ids=section=>section.querySelectorAll('.dm-row').map(el=>el.dataset.messageId);
 assert.equal(groups.length,1);
 assert.deepEqual(ids(groups[0]),['first','related']);
 assert.deepEqual(ids(list),['first','related','unrelated']);
 list.querySelectorAll('.dm-row')[1].focus();
 options.threadMode='separate';draw();
 assert.deepEqual(ids(list),['first','unrelated','related']);
 assert.equal(document.activeElement.dataset.messageId,'related');
});
