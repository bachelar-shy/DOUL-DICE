import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const python=process.env.DICE_TASK_PYTHON,source=process.env.DICE_TASK_SOURCE;if(!python||!source)throw Error('Pinned engine source and interpreter required');
const worker=fileURLToPath(new URL('./task-ai-draft-fixture.py',import.meta.url));
const category='00000000-0000-4000-8000-000000000001',task={intent:'create',task_type:'action',title:'Synthetic drawing check',category,actor:null,due:'2026-12-07T15:00',requested_due:null,promise_due:null,priority:'normal',target:null};
const payload=(item,language='en')=>({now:'2026-12-06T10:00:00+07:00',language,text:'Synthetic task note',categories:[{id:category,name:'General',kind:'general'}],own:[],synthetic_response:{status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({items:[item]})}]}]}});
function run(input){const r=spawnSync(python,['-I','-B',worker,source],{input:JSON.stringify(input),encoding:'utf8',timeout:5000});return {status:r.status,result:JSON.parse(r.stdout)}}
for(const language of ['ko','vi','en']){const r=run(payload(task,language));assert.equal(r.status,0);assert.equal(r.result.drafts[0].due,'2026-12-07T15:00');assert.equal(r.result.output_language,language)}
const bad=run(payload({...task,category:'unauthorized'}));assert.equal(bad.status,2);
const malformed=run(payload({...task,due:'tomorrow'}));assert.equal(malformed.result.drafts[0].due,null);
const info=run(payload({...task,intent:'info',title:''}));assert.deepEqual(info.result.drafts,[]);
const operation=run(payload({...task,intent:'complete'}));assert.equal(operation.result.operations[0].requires_confirmation,true);assert.deepEqual(operation.result.drafts,[]);
console.log('PASS existing DOUL Task v3 offline draft contract: three locales, scope rejection, invalid date review, no auto-mutation');
