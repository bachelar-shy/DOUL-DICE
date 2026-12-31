import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const core=readFileSync(new URL('../apps/web/v018/core.js',import.meta.url),'utf8');
const slice=core.slice(core.indexOf('let replyLookupSerial='),core.indexOf('function replyQuoteLabel('));
const id='11111111-2222-3333-4444-555555555555',epoch='a'.repeat(32);
function envelope(overrides={}) { const msg={id,seq:7,room_id:'general',revision:2,text:'source',sender_name:'A',hidden:false,recalled:false};return {room_id:'general',mode:'around',limit:1,membership_epoch:epoch,anchor:{id,seq:7},bounds:{count:1,oldest_seq:7,newest_seq:7},event_cursor_eligible:false,event_watermark:null,messages:[msg],...overrides}; }
function fixture({quoteRange=null}={}) {
 const requests=[];let resolve;
 const f={AbortController,requests,room:'general',generation:9,person:{id:'actor'},token:'fixture',loginSerial:4,rooms:[{id:'general',membership_epoch:epoch}],windowVisit:{identity:{epoch}},reply:{id,quoteRange,pending:true},social:{hidden:new Set(),recalled:new Set()},
 boundedEntryEnabled:()=>true,windowIdentity(){return {actorId:'actor',sessionId:'4',roomId:room,epoch,generation}},socialIndex(){return social},
 api:(path,method,data,options)=>{requests.push({path,method,options});return new Promise(r=>{globalThis.resolveOuter=r})},updateComposer(){},saveDrafts(){this.saves=(this.saves||0)+1}};
 const setup=`let room='general',generation=9,reply={id:'${id}',quoteRange:${quoteRange?JSON.stringify(quoteRange):'null'},pending:true},windowVisit={identity:{epoch:'${epoch}'}},person={id:'actor'};const social=${JSON.stringify({hidden:[],recalled:[]})};social.hidden=new Set();social.recalled=new Set();let loginSerial=4;const boundedEntryEnabled=()=>true;const windowIdentity=()=>({actorId:'actor',sessionId:String(loginSerial),roomId:room,epoch:'${epoch}',generation});const socialIndex=()=>social;const api=(path,method,data,options)=>{requests.push({path,method,options});return new Promise(r=>{globalThis.resolveOuter=r})};const updateComposer=()=>{};const saveDrafts=()=>{saves++};let saves=0;`;
 runInNewContext(setup+slice+'\nglobalThis.resolvePendingReply=resolvePendingReply;globalThis.cancelReplyLookup=cancelReplyLookup;globalThis.getReply=()=>reply;globalThis.setReply=v=>reply=v;globalThis.getGeneration=()=>generation;globalThis.setGeneration=v=>generation=v;globalThis.setVisit=v=>windowVisit=v;globalThis.getSaves=()=>saves;',f);
 return {f,requests,respond:value=>f.resolveOuter(value),run:()=>f.resolvePendingReply(),getReply:()=>f.getReply(),cancel:()=>f.cancelReplyLookup(),setReply:v=>f.setReply(v),setGeneration:v=>f.setGeneration(v),setVisit:v=>f.setVisit(v),getSaves:()=>f.getSaves()};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('restored id-only reply resolves from real snake-case limit-one envelope without read or POST',async()=>{
 const x=fixture();x.run();assert.equal(x.requests.length,1);assert.match(x.requests[0].path,/mode=around&limit=1&anchor_id=/);assert.equal(x.requests[0].method,'GET');x.respond(envelope());await tick();assert.equal(x.getReply().text,'source');assert.equal(x.getReply().pending,undefined);assert.equal(x.getSaves(),1);
});
test('valid quote restores exact range; changed revision remains terminal and does not refetch',async()=>{
 const x=fixture({quoteRange:{start:1,end:4,revision:2}});x.run();x.respond(envelope());await tick();assert.deepEqual({...x.getReply().quoteRange},{start:1,end:4,revision:2});
 const y=fixture({quoteRange:{start:1,end:4,revision:1}});y.run();y.respond(envelope());await tick();assert.equal(y.getReply().pending,true);y.run();assert.equal(y.requests.length,1);
});
test('hidden, recalled and malformed rows remain pending without retries',async()=>{
 for(const bad of [envelope({messages:[{...envelope().messages[0],hidden:true}]}),envelope({messages:[{...envelope().messages[0],recalled:true}]}),envelope({bounds:{count:2,oldest_seq:7,newest_seq:8}})]){const x=fixture();x.run();x.respond(bad);await tick();assert.equal(x.getReply().pending,true);x.run();assert.equal(x.requests.length,1)}
});
test('cancel fences a late response; replacement and A-B-A identities cannot publish',async()=>{
 const x=fixture();x.run();const old=x.requests[0];x.cancel();x.setReply(null);x.run();x.respond(envelope());await tick();assert.equal(x.getReply(),null);assert.equal(old.options.signal.aborted,true);
 const y=fixture();y.run();const respond=y.respond;y.setReply({id:'B',pending:true});y.setGeneration(10);y.setVisit({identity:{epoch}});y.run();respond(envelope());await tick();assert.equal(y.getReply().id,'B');
});
