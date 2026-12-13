import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOpenAITranslationProvider,createConfiguredTranslationProvider} from '../services/openai-translation.mjs';
import {createTranslation} from '../services/translation.mjs';
const vi='Đây là chuyến thăm chính thức Việt Nam lần thứ tư của Tổng thống Lukashenko và là sự kiện có ý nghĩa đặc biệt quan trọng trong quan hệ hai nước, khi hai bên đang hướng tới kỷ niệm 35 năm thiết lập quan hệ ngoại giao.';
const ko='이번 방문은 루카셴코 대통령의 네 번째 베트남 공식 방문으로, 양국이 수교 35주년을 앞두고 있는 가운데 양국 관계에 특별히 중요한 의미를 지닌 행사입니다.';
const mock=fn=>({responses:{create:async(req,opts)=>({status:'completed',output_text:JSON.stringify({units:await fn(JSON.parse(req.input).units,req,opts)})})}});
test('exact reported Vietnamese sentence uses one Luna Low Responses call, without any local detector',async t=>{
 const noLocal=t.mock.method(globalThis,'fetch',async()=>{throw Error('No local network call allowed')});
 let calls=0;
 const p=makeOpenAITranslationProvider({client:mock((units,req,opts)=>{
  calls++;assert.equal(req.model,'gpt-6-luna');assert.deepEqual(req.reasoning,{effort:'low'});
  assert.equal(req.store,false);assert.equal(req.tools,undefined);assert.equal(req.text.format.strict,true);
  assert.equal(opts.maxRetries,0);assert.equal(units.length,1);assert.equal(units[0].text,vi);
  return [{index:0,source:'vi',text:ko}]
 })});
 assert.deepEqual(await p(vi,'ko'),{text:ko,source:'vi'});assert.equal(calls,1);
 assert.equal(noLocal.mock.callCount(),0);assert.equal(p.providerName,'openai')
});
test('Korean to Vietnamese preserves newline, drawing number and time',async()=>{
 const p=makeOpenAITranslationProvider({client:mock(units=>{
  assert.deepEqual(units.map(u=>u.text),['도면 S-204를 검토하세요.','회의는 15:30입니다.']);
  return [{index:0,source:'ko',text:'Vui lòng kiểm tra bản vẽ S-204.'},{index:1,source:'ko',text:'Cuộc họp lúc 15:30.'}]
 })});
 assert.deepEqual(await p('도면 S-204를 검토하세요.\n\n회의는 15:30입니다.','vi'),{text:'Vui lòng kiểm tra bản vẽ S-204.\n\nCuộc họp lúc 15:30.',source:'ko'})
});
test('same language and neutral-only content do not invent translation',async()=>{
 let n=0;const p=makeOpenAITranslationProvider({client:mock(units=>{n++;return units.map(u=>({...u,source:'ko'}))})});
 assert.deepEqual(await p('회의 자료','ko'),{text:'회의 자료',source:'ko'});
 assert.deepEqual(await p('35%','vi'),{text:'35%',source:'unknown'});assert.equal(n,1)
});
test('invalid, unknown, reordered, echoed, wrong-language and altered-number output are rejected',async()=>{
 const samples=[
 [],
 [{index:1,source:'vi',text:ko}],
 [{index:0,source:'unknown',text:ko}],
 [{index:0,source:'vi',text:vi}],
 [{index:0,source:'vi',text:ko.replace('35','36')}],
 [{index:0,source:'neutral',text:vi}]
 ];
 for(const units of samples){const p=makeOpenAITranslationProvider({client:mock(()=>units)});await assert.rejects(p(vi,'ko'),/Source language|Translation language/)}
});
test('provider failures are sanitized and never trigger a local fallback',async()=>{
 const p=makeOpenAITranslationProvider({client:{responses:{create:async()=>{throw Error('private provider diagnostic')}}}});
 await assert.rejects(p(vi,'ko'),e=>e.message==='API translation unavailable')
});
test('configuration requires explicit API selection, transfer approval and service credential',async()=>{
 const valid={enabled:true,provider:'openai',dataTransferApproved:true,model:'gpt-6-luna',reasoningEffort:'low'};
 let calls=0;const factory=async key=>{calls++;assert.equal(key,'synthetic-test-only');return mock(()=>[])};
 assert.equal(await createConfiguredTranslationProvider({config:null,env:{},sdkFactory:factory}),null);
 for(const config of [{...valid,dataTransferApproved:false},{...valid,model:'other'},{...valid,provider:'local'},valid])await assert.rejects(createConfiguredTranslationProvider({config,env:{},sdkFactory:factory}),/API translation unavailable/);
 assert.equal(calls,0);
 const p=await createConfiguredTranslationProvider({config:valid,env:{DICE_TRANSLATION_API_KEY:'synthetic-test-only'},sdkFactory:factory});
 assert.equal(p.providerName,'openai');assert.equal(calls,1)
});
test('existing authorized message cache and post-provider access verification are retained',async()=>{
 let calls=0,verify=0,reads=0;
 const provider=makeOpenAITranslationProvider({client:mock(()=>{calls++;return [{index:0,source:'vi',text:ko}]})});
 const svc=createTranslation({provider,readMessage:async()=>{reads++;return {text:vi,revision:1,membership_epoch:'fixture'}}});
 assert.equal(svc.ready().provider,'openai');
 const auth=async()=>{verify++};
 assert.deepEqual(await svc.message('r','u','m',{target:'ko'},auth),{text:ko,source:'vi',target:'ko',unchanged:false});
 await svc.message('r','u','m',{target:'ko'},auth);
 assert.equal(calls,1);assert.equal(verify,2);assert.equal(reads,4);assert.equal(svc.ready().cache_hits,1);
 await assert.rejects(svc.message('r','u','m',{target:'ko'},async()=>{throw Error('revoked')}),/revoked/);assert.equal(calls,1)
});

test('explicit approved DOUL Work JSON credential is referenced in place, never copied',async()=>{
 const {mkdtemp,writeFile,chmod,readFile,rm,realpath}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(await realpath(tmpdir()),'dice-credential-fixture-'));
 const file=join(dir,'openai.json'),synthetic='sk-synthetic_fixture_only_no_real_key';
 try{
  const original=JSON.stringify({api_key:synthetic});await writeFile(file,original,{mode:0o600});
  const cfg={enabled:true,provider:'openai',model:'gpt-6-luna',reasoningEffort:'low',dataTransferApproved:true,keyFile:file,keyFileFormat:'doul-work-json'};
  let calls=0;
  const factory=async key=>{assert.equal(key,synthetic);calls++;return mock(()=>[])};
  await assert.rejects(createConfiguredTranslationProvider({config:cfg,env:{},sdkFactory:factory}),/API translation unavailable/);
  const p=await createConfiguredTranslationProvider({config:{...cfg,sharedCredentialApproved:true},env:{},sdkFactory:factory});
  assert.equal(p.providerName,'openai');assert.equal(calls,1);
  assert.equal(await readFile(file,'utf8'),original);
  await chmod(file,0o644);
  await assert.rejects(createConfiguredTranslationProvider({config:{...cfg,sharedCredentialApproved:true},env:{},sdkFactory:factory}),/API translation unavailable/);
  assert.equal(calls,1);
 }finally{await rm(dir,{recursive:true,force:true})}
});
