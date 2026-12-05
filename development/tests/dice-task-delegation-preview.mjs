import assert from 'node:assert/strict';
import {generateKeyPair,exportSPKI} from 'jose';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
import {createTaskDelegationIssuer} from '../services/task-integration/task-delegation.mjs';
const dir=await mkdtemp(join(tmpdir(),'dice-delegation-'));
const realm='https://id.example.invalid/realms/fixture',issuer='dice-bridge-fixture',audience='doul-task-fixture',keyId='fixture-key';
const {privateKey,publicKey}=await generateKeyPair('RS256',{modulusLength:2048});
const proof={issuer:realm,subject:'fixture-subject',diceId:'minh',taskId:'demo1',linkRevision:1};
const bridge=createTaskDelegationIssuer({privateKey,keyId,issuer,audience,resolveSession:(session)=>session==='fixture-session'?proof:null});
const worker=fileURLToPath(new URL('../services/task-integration',import.meta.url));const python=process.env.DICE_TASK_AUTH_PYTHON;if(!python)throw Error('Python with PyJWT required');
const run=async payload=>{
 const script="import sys,json,pathlib;sys.path.insert(0,sys.argv[1]);from task_delegation import TaskDelegationVerifier,DelegationDenied; d=json.load(sys.stdin);v=TaskDelegationVerifier(public_key=pathlib.Path(sys.argv[2]).read_text(),key_id=d['kid'],issuer=d['issuer'],audience=d['audience'],realm_issuer=d['realm'],resolve_link=lambda i,s:d['link'] if i==d['realm'] and s=='fixture-subject' else None,replay_db=sys.argv[3]);\ntry: print(v.verify(d['token'],d['operation'],bytes.fromhex(d['body'])))\nexcept DelegationDenied: print('denied')";
 const r=spawnSync(python,['-I','-B','-c',script,worker,join(dir,'public.pem'),join(dir,'replay.sqlite')],{input:JSON.stringify(payload),encoding:'utf8',timeout:10000});
 assert.equal(r.status,0,r.stderr);return r.stdout.trim();
};
try{
 await writeFile(join(dir,'public.pem'),await exportSPKI(publicKey));
 const body=Buffer.from(JSON.stringify({category:'g1',title:'SYNTHETIC'})),link={...proof,enabled:true,taskEnabled:true,revision:1};
 const make=async(operation='create',b=body)=>({token:await bridge.sign({session:'fixture-session',operation,body:b}),operation,body:b.toString('hex'),kid:keyId,issuer,audience,realm,link});
 const valid=await make();assert.equal(await run(valid),'demo1');assert.equal(await run(valid),'denied');
 assert.equal(await run({...await make(),operation:'done'}),'denied');
 assert.equal(await run({...await make(),body:Buffer.from('changed').toString('hex')}),'denied');
 assert.equal(await run({...await make(),link:{...link,revision:2}}),'denied');
 assert.equal(await run({...await make(),link:{...link,enabled:false}}),'denied');
 assert.equal(await run({...await make(),link:{...link,taskId:'demo2'}}),'denied');
 assert.equal(await run({...await make(),audience:'wrong'}),'denied');
 await assert.rejects(bridge.sign({session:'unknown',operation:'create',body}),{status:403});
 await assert.rejects(bridge.sign({session:'fixture-session',operation:'admin',body}),{status:403});
 console.log(JSON.stringify({passed:true,crossLanguageSignature:true,persistentReplay:true,bodyBinding:true,operationBinding:true,revokedMapping:true,wrongAudience:true,sessionRequired:true}));
}finally{await rm(dir,{recursive:true,force:true})}
