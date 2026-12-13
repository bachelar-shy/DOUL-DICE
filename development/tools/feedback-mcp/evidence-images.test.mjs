import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {chmod,mkdtemp,readFile,realpath,readdir,rm,stat,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {buildFeedbackMcp} from './server.mjs';
import {LIMITS} from '../../services/feedback/constants.mjs';

const token=()=>randomBytes(32).toString('base64url');
const api_origin='http://127.0.0.1';
const tokens={read_evidence_images:token()};
const ticket_number='FB-20000101-0001',attachment_id=randomUUID();
const list='list_feedback_evidence_images',get='fetch_feedback_evidence_image';
const png=Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082','hex');
const image={id:attachment_id,mime_type:'image/png',size_bytes:png.length};
async function connect(t,config){
  const server=buildFeedbackMcp({api_origin,...config});
  const client=new Client({name:'fixture',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  t.after(()=>client.close());
  await server.connect(a);
  await client.connect(b);
  return client;
}
async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'dice-evidence-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const client=await connect(t,{tokens,evidence_directory:dir});
  const call=async(name,response)=>{
    const transport=t.mock.method(globalThis,'fetch',async()=>response);
    const args=name===list?{ticket_number}:{ticket_number,attachment_id};
    const reply=await client.callTool({name,arguments:args});
    transport.mock.restore();
    assert.equal(transport.mock.callCount(),1);
    const [url,opts]=transport.mock.calls[0].arguments;
    assert.equal(url.href,api_origin+'/api/phase2/v1/feedback/automation/tickets/'+ticket_number+'/evidence-images'+
      (name===list?'':'/'+attachment_id+'/content'));
    assert.ok(opts.headers.Authorization==='Bearer '+tokens.read_evidence_images);
    assert.equal(opts.redirect,'error');
    assert.equal(reply.content.length,1);
    assert.equal(reply.content[0].type,'text');
    const json=JSON.stringify(reply);
    assert.ok(!json.includes(tokens.read_evidence_images)&&!json.includes(png.toString('base64'))&&!json.includes('private-marker'));
    const value=JSON.parse(reply.content[0].text);
    assert.equal(!!reply.isError,['scope_denied','fetch_failed'].includes(value.status));
    return value;
  };
  return {client,dir,call};
}
test('image tools require opt-in, distinct token, private destination and exact selectors',async t=>{
  const legacy=await connect(t,{tokens:{read:token()}});
  assert.deepEqual((await legacy.listTools()).tools.map(x=>x.name),['list_feedback','get_feedback']);
  assert.throws(()=>buildFeedbackMcp({api_origin,tokens}));
  assert.throws(()=>buildFeedbackMcp({api_origin,tokens:{...tokens,read:tokens.read_evidence_images},evidence_directory:tmpdir()}));
  const {client}=await fixture(t);
  assert.deepEqual((await client.listTools()).tools.map(x=>x.name),[list,get]);
  const network=t.mock.method(globalThis,'fetch',async()=>Response.error());
  for(const args of [{ticket_number:'FB-*',attachment_id},{ticket_number,attachment_id:'../image'},
    {ticket_number,attachment_id,path:'/tmp/x'},{ticket_number,attachment_id,url:'https://example.invalid'}])
    assert.ok((await client.callTool({name:get,arguments:args})).isError);
  assert.equal(network.mock.callCount(),0);
});
test('MCP separates empty, denied and failed reads and saves only validated owner-private bytes',async t=>{
  const {dir,call}=await fixture(t);
  assert.deepEqual(await call(list,Response.json({images:[]})),{status:'none',images:[]});
  assert.deepEqual(await call(list,Response.json({images:[image]})),{status:'available',images:[image]});
  for(const name of [list,get]){
    for(const status of [401,403,404,500])
      assert.deepEqual(await call(name,new Response('private-marker',{status})),{status:status<404?'scope_denied':'fetch_failed'});
  }
  const saved=await call(get,new Response(png,{headers:{'Content-Type':'image/png','Content-Disposition':'attachment; filename=private-marker'}}));
  assert.equal(saved.status,'saved');
  assert.equal(dirname(saved.path),await realpath(dir));
  assert.match(saved.path,/\/[\da-f-]{36}\.png$/);
  assert.equal((await stat(saved.path)).mode&0o777,0o600);
  assert.deepEqual(await readFile(saved.path),png);
});
test('invalid metadata, redirect, unsafe MIME, oversized or truncated data leave no file',async t=>{
  const {dir,call}=await fixture(t);
  for(const value of [{images:[{...image,name:'private-marker'}]},{images:Array(6).fill(image)},{images:[{...image,size_bytes:LIMITS.maxAttachmentBytes+1}]}])
    assert.deepEqual(await call(list,Response.json(value)),{status:'fetch_failed'});
  const binary=(data,headers={})=>new Response(data,{headers:{'Content-Type':'image/png',...headers}});
  for(const response of [Response.redirect('https://example.invalid'),binary('<svg/>'),binary(png,{'Content-Type':'image/svg+xml'}),
    binary(png,{'Content-Type':'image/jpeg'}),binary(png,{'Content-Length':'10485761'}),binary(png,{'Content-Length':'400'}),
    binary(new ReadableStream({start(c){c.enqueue(Buffer.alloc(LIMITS.maxAttachmentBytes));c.enqueue(png);c.close()}}))])
    assert.deepEqual(await call(get,response),{status:'fetch_failed'});
  assert.deepEqual(await readdir(dir),[]);
});
test('reject symlink or exposed destination before requesting bytes',async t=>{
  const {dir,client}=await fixture(t);
  const link=join(dir,'alias');
  await symlink(dir,link);
  const alias=await connect(t,{tokens,evidence_directory:link});
  const network=t.mock.method(globalThis,'fetch',async()=>Response.error());
  for(const c of [alias,client]){
    if(c===client)await chmod(dir,0o755);
    const reply=await c.callTool({name:get,arguments:{ticket_number,attachment_id}});
    assert.equal(JSON.parse(reply.content[0].text).status,'fetch_failed');
  }
  assert.equal(network.mock.callCount(),0);
});
