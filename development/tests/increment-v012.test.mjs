import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID} from 'node:crypto';import {createDice} from '../services/server.mjs';
test('translation validation, image preview, private links and group sharing policy',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-increment-'));let calls=0;
 const svc=createDice({database:join(dir,'test.sqlite'),translationProvider:async(text,target)=>{calls++;return {text:target==='vi'?'Bản dịch kiểm thử: '+text:'QA: '+text,source:'ko'}}});
 try{
 const base=await svc.start();
 async function req(path,tok,method='GET',data,expected=200){const r=await fetch(base+path,{method,headers:{...(tok?{Authorization:'Bearer '+tok}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});assert.equal(r.status,expected,path+' '+(r.status!==expected?await r.text():''));return r.headers.get('content-type')?.includes('application/json')?r.json():{type:r.headers.get('content-type'),bytes:Buffer.from(await r.arrayBuffer())}}
 const A=(await req('/api/dev/login',null,'POST',{user:'minh'})).token,B=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).token;
 const general='/api/rooms/general';
 assert.equal((await req('/api/translation/status',A)).enabled,true);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2S8AAAAASUVORK5CYII=','base64');
 const m=(await req(general+'/messages',A,'POST',{client_id:randomUUID(),text:'오늘 도면을 검토합니다.',attachments:[{filename:'preview.png',data:png.toString('base64')},{filename:'not-image.png',data:Buffer.from('<svg>unsafe</svg>').toString('base64')}]},201)).message;
 const p=general+'/messages/'+m.id;
 assert.equal(m.attachments[0].mime,'image/png');
 assert.equal(m.attachments[1].mime,'application/octet-stream');
 const image=await req(p+'/attachment?preview=1',B);assert.equal(image.type,'image/png');assert.deepEqual(image.bytes,png);
 await req(p+'/attachment?preview=1&part=1',B,'GET',null,415);
 const t=await req(p+'/translation',B,'POST',{target:'vi'});assert.equal(t.target,'vi');assert.equal(t.source,'ko');assert.equal(calls,1);
 assert.deepEqual(await req(p+'/translation',B,'POST',{target:'vi'}),t);assert.equal(calls,1);
 await req(p+'/translation',B,'POST',{target:'bad'},400);
 await req('/api/translation/draft',A,'POST',{text:'x'.repeat(2001),target:'vi'},400);
 assert.ok((await req('/api/translation/draft',A,'POST',{text:'안녕하세요',target:'vi'})).text.includes('안녕하세요'));
 assert.equal((await req(p+'/link-check',B)).ok,true);
 const self=(await req('/api/self-chat',A,'POST',{},201)).room;
 const privateMsg=(await req('/api/rooms/'+self.id+'/messages',A,'POST',{client_id:randomUUID(),text:'private'},201)).message;
 const privatePath='/api/rooms/'+self.id+'/messages/'+privateMsg.id;
 await req(privatePath+'/link-check',B,'GET',null,403);
 await req(privatePath+'/translation',B,'POST',{target:'vi'},403);
 await req(general+'/management',B,'POST',{action:'policy',manager_invites_only:true,restrict_sharing:true},403);
 await req(general+'/management',A,'POST',{action:'announcement',text:'Synthetic announcement'});
 assert.equal((await req('/api/rooms',B)).rooms.find(r=>r.id==='general').announcement_text,'Synthetic announcement');
 await req(general+'/management',A,'POST',{action:'policy',manager_invites_only:true,restrict_sharing:true});
 assert.equal((await req('/api/rooms',B)).rooms.find(r=>r.id==='general').restrict_sharing,1);
 await req(p+'/attachment',B,'GET',null,403);
 assert.deepEqual((await req(p+'/attachment?preview=1',B)).bytes,png);
 await req(general+'/forward',A,'POST',{operation_id:randomUUID(),ids:[m.id],revisions:[0],destinations:[self.id],kind:'individual',comment:''},403);
 await req(p+'/edit',A,'POST',{edit_id:randomUUID(),expected_revision:0,text:'도면 변경'});
 assert.notEqual((await req(p+'/translation',B,'POST',{target:'vi'})).text,t.text);
 await req(p+'/recall',A,'POST',{});
 await req(p+'/translation',B,'POST',{target:'vi'},409);
 await req(p+'/attachment?preview=1',B,'GET',null,409);
 await req(p+'/link-check',B,'GET',null,409);
 const stats=(await req('/api/admin/system',A)).translation;assert.ok(stats.requests>=3);assert.equal(stats.cache_hits,1);
 }finally{await svc.close();await rm(dir,{recursive:true,force:true})}
});
