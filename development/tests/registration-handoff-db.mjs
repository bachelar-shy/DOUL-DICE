import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createProjectIntake} from '../services/project-execution/intake.mjs';
import {createExecutionSetup} from '../services/project-execution/setup.mjs';
// All rows in the caller's disposable project-execution Docker fixture.
export async function checkIntakeHandoff({pool,runtimePool,creator,member,outsider}){
 const service=createProjectIntake(runtimePool),setup=createExecutionSetup(runtimePool);
 for(const method of ['manual','template','contract_review']){
  const template=method==='template'?'permitting':null;
  const data={code:'G15-'+method,name:'QA '+method,operation_id:randomUUID(),creation_method:method,preferred_template:template,color:null,client_id:null,contact_id:null,start_date:'2026-12-11',billable:null,members:[member],project_type:null};
  if(method==='contract_review'){
   const preview=await service.preview(creator,{format:'text',name:'Receipt fixture',text:'Project Name: '+data.name+'\nProject Code: '+data.code+'\nCommencement Date: '+data.start_date+'\nFee: VND 100'});
   assert.equal(preview.requires_review,true);
   assert.deepEqual(Object.fromEntries(preview.candidates.map(x=>[x.field,x.value])),{name:data.name,code:data.code,start_date:data.start_date});
  }
  await assert.rejects(service.create(creator,{...data,code:'    '}),{status:400});
  await assert.rejects(service.create(member,data),{status:403});
  const results=await Promise.all([service.create(creator,data),service.create(creator,data)]);
  assert.deepEqual(results[0],results[1]);
  const id=results[0].project_id;
  await assert.rejects(service.create(creator,{...data,name:'Divergent'}),{status:409});
  await assert.rejects(service.create(creator,{...data,operation_id:randomUUID()}),{status:409});
  const canonical=(await pool.query('SELECT id FROM dice_tasks.projects WHERE code=$1',[data.code])).rows;
  assert.deepEqual(canonical,[{id}]);
  const current=await service.read(member,id);
  assert.equal(current.intake.creation_method,method);
  assert.equal(current.intake.preferred_template,template);
  assert.equal(current.intake.start_date,data.start_date);
  assert.equal(current.can_write,false);
  await assert.rejects(service.read(outsider,id),{status:403});
  const state=await setup.get(creator,id,'en');assert.equal(state.can_apply,true);
  const t=template?state.templates.find(x=>x.key===template):state.templates[0],ph=t.phases[0];
  const plan={template:t.key,locale:'en',expected_profile_revision:0,location:null,scope:null,note:null,phases:[{key:ph.key,name:ph.name,start:data.start_date,finish:null,deliverables:[],plan_items:false}],qa:false};
  const operation=randomUUID();
  await assert.rejects(setup.apply(member,id,plan,operation),{status:403});
  await assert.rejects(setup.apply(creator,id,{...plan,expected_profile_revision:99},operation),{status:409});
  assert.equal((await setup.get(creator,id,'en')).counts.phases,0);
  const applied=await setup.apply(creator,id,plan,operation);assert.equal(applied.project_id,id);
  assert.deepEqual(await setup.apply(creator,id,plan,operation),applied);
  assert.equal((await setup.get(creator,id,'en')).counts.phases,1);
  assert.equal((await pool.query('SELECT * FROM dice_project_execution.finance_grants WHERE project_id=$1',[id])).rowCount,0);
 }
 console.log('PASS G14_G15_DB manual/template/contract concurrent retries, role checks, no finance grant, settings conflict rollback and replay');
}
