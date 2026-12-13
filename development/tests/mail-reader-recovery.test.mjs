import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mountMail} from '../apps/web/mail/mail-ui.js';

// Minimal DOM for mount state and keyboard focus. CSS visibility is covered
// separately by the browser fixture.
class Element {
 constructor(tag, document){
  this.tag=tag;
  this.document=document;
  this.children=[];
  this.dataset={};
  this.attributes=new Map();
  this.events=new Map();
  this.classList={
   add:name=>{this.className=[this.className,name].filter(Boolean).join(' ')},
   remove:()=>{}
  };
 }
 get textContent(){return (this.text??'')+this.children.map(child=>child.textContent).join('')}
 set textContent(text){this.replaceChildren();this.text=text}
 get isConnected(){return this.document.body.contains(this)}
 append(...children){for(const child of children)this.insert(child,this.children.length)}
 prepend(...children){children.reverse().forEach(child=>this.insert(child,0))}
 insert(child,index){
  child.parent?.children.splice(child.parent.children.indexOf(child),1);
  child.parent=this;
  this.children.splice(index,0,child);
 }
 replaceChildren(...children){
  for(const child of this.children){
   if(child.contains(this.document.activeElement))this.document.activeElement=this.document.body;
   child.parent=null;
  }
  this.children=[];
  this.text='';
  this.append(...children);
 }
 setAttribute(name,value){this.attributes.set(name,value)}
 addEventListener(name,listener){this.events.set(name,listener)}
 click(){return this.events.get('click')?.()}
 focus(){this.document.activeElement=this}
 contains(element){return this===element||this.children.some(child=>child.contains(element))}
 matches(selector){
  return selector.startsWith('.') ? this.className?.split(' ').includes(selector.slice(1)) :
   this.tag===selector;
 }
 closest(selector){return this.matches(selector)?this:this.parent?.closest(selector)}
 querySelectorAll(selector){
  const selectors=selector.split(',');
  return this.children.flatMap(child=>[
   ...(selectors.some(value=>child.matches(value))?[child]:[]), ...child.querySelectorAll(selector)
  ]);
 }
 getClientRects(){
  return this.matches('.dm-list')&&this.document.body.dataset.mailReader==='true'?[]:[{}];
 }
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const message={id:'fixture-message',mailboxId:'fixture-mailbox',subject:'Fixture message',
 sender:'sender@example.test',recipients:[],isRead:false,revision:1,bodyText:'Fixture body'};
const detail='/mail/messages/'+message.id;
const account='/mail/accounts/'+message.mailboxId;

function fixture(t){
 const document={createElement:tag=>new Element(tag,document)};
 document.documentElement={dataset:{}};
 document.createElementNS=(_namespace,tag)=>document.createElement(tag);
 const root=document.body=document.createElement('main');
 document.activeElement=root;
 const restore=new Map();
 for(const [key,value] of Object.entries({document,window:new EventTarget(),navigator:{onLine:true}})){
  restore.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
  Object.defineProperty(globalThis,key,{value,configurable:true});
 }
 const requests=[];
 let detailStatus=503;
 const mounted=mountMail(root,{onOpenSettings(){},viewOptions:{layout:'list'},async api(method,url){
  requests.push([method,url]);
  assert.equal(method,'GET');
  const path=url.split('?')[0];
  switch(path){
   case '/mail/accounts': return {mailboxes:[{id:message.mailboxId,address:'inbox@example.test'}]};
   case account+'/personal/label': return {entries:[]};
   case account+'/folders': return {folders:[]};
   case account+'/smart-inbox': return {enabled:false};
   case account+'/messages': return {messages:[message]};
   case detail:
    if(detailStatus)throw Object.assign(new Error('Fixture failure'),{status:detailStatus});
    return message;
   default: assert.fail('Unexpected fixture route '+path);
  }
 }});
 t.after(()=>{
  mounted.dispose();
  for(const [key,descriptor] of restore){
   if(descriptor)Object.defineProperty(globalThis,key,descriptor);
   else delete globalThis[key];
  }
 });
 return {root,document,requests,status(value){detailStatus=value},
  find:selector=>root.querySelectorAll(selector)[0]};
}

test('Transient detail failure keeps list-layout recovery accessible and Retry only reads',async t=>{
 const f=fixture(t);
 await settle();
 let row=f.find('.dm-row');
 row.focus();
 row.click();
 await settle();
 const reader=f.find('.dm-reader');
 assert.equal(f.root.dataset.mailReader,'true','list layout must keep the reader visible');
 assert.match(reader.textContent,/Unable to load mail/);
 assert.doesNotMatch(reader.textContent,/Fixture body/);
 assert.equal(f.document.activeElement,reader);
 f.find('.dm-reader-back').click();
 assert.equal(f.root.dataset.mailReader,'false');
 assert.equal(f.document.activeElement,row);

 row.click();
 await settle();
 f.status(null);
 const retry=f.find('.dm-read-retry');
 retry.focus();
 await retry.click();
 await settle();
 assert.equal(f.root.dataset.mailReader,'true');
 assert.match(reader.textContent,/Fixture body/);
 assert.equal(f.document.activeElement,reader);
 f.find('.dm-reader-back').click();
 row=f.find('.dm-row');
 assert.equal(f.document.activeElement,row);
 assert.ok(f.requests.filter(([,path])=>path===detail).length>=3);
 assert.ok(f.requests.every(([method])=>method==='GET'));
});

test('A restricted detail clears the reader and offers no Retry',async t=>{
 const f=fixture(t);
 f.status(403);
 await settle();
 f.find('.dm-row').click();
 await settle();
 assert.equal(f.root.dataset.mailReader,'false');
 assert.equal(f.find('.dm-reader').textContent,'Unavailable');
 assert.equal(f.find('.dm-read-retry'),undefined);
 assert.ok(f.requests.some(([,path])=>path===detail));
});
