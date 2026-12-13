import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function checkV020Policy({base,pool,project,actor,member,other,tokenA,tokenB,tokenD}){
 const prefix='/api/projects/'+project+'/execution/',op=randomUUID;
 async function call(token,path,status=200,data,method=data===undefined?'GET':'POST',idempotencyKey=op()){
  const r=await fetch(base+prefix+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data===undefined?{}:{'Content-Type':'application/json','Idempotency-Key':idempotencyKey})},body:data===undefined?undefined:JSON.stringify(data)});const j=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(j.error??''));return j;
 }
 const draft={direction:'receivable',counterparty_label:'Synthetic owner',contract_code:'LEAD-020-IN',version:{expected_revision:0,amount_minor:'1000',currency:'VND',amount_scale:0,tax_basis:'net',source_sha256:'a'.repeat(64),clause_locator:'Synthetic clause',effective_date:'2026-12-01',terms_note:'Fixture only',reason:'Fixture'}};
 await call(tokenA,'contract-drafts',403);await call(tokenB,'contract-drafts',403);await call(tokenD,'contract-drafts',403);await call(null,'contract-drafts',401);
 const grantor='fixture-v020-policy-approver';await pool.query('INSERT INTO public.users(id,name) VALUES($1,$2)',[grantor,'Synthetic independent approver']);await pool.query('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[grantor,'super_admin']);await pool.query('INSERT INTO dice_project_execution.finance_grants(project_id,user_id,capability,granted_by) VALUES($1,$2,$3,$6),($1,$4,$5,$6)',[project,actor,'drafter',member,'reader',grantor]);
 const inContract=await call(tokenA,'contract-drafts',200,draft);assert.equal(inContract.payment_authorized,false);assert.equal(inContract.approval_authorized,false);assert.equal(inContract.source_verification,'not_verified');
 const outContract=await call(tokenA,'contract-drafts',200,{...draft,direction:'payable',contract_code:'LEAD-020-OUT',counterparty_label:'Synthetic supplier'});
 await call(tokenB,'contract-drafts',403,{...draft,contract_code:'DENIED'});
 for(const [id,code,amount] of [[inContract.id,'IN',650],[outContract.id,'OUT',80]]){
  const path='contract-drafts/'+id+'/reports';const record=(kind,amount,ref,parent=null,second=null)=>({contract_revision:1,event_kind:kind,reference_code:code+'-'+ref,event_date:'2026-12-06',due_date:null,period_start:null,period_end_exclusive:null,amount_minor:String(amount),parent_id:parent,second_parent_id:second,evidence_sha256:'b'.repeat(64),evidence_locator:'Fixture '+ref});
  const claim=await call(tokenA,path,200,record('claim',amount,'CLAIM'));const cert=await call(tokenA,path,200,record('certification',amount,'CERT',claim.id));const invoice=await call(tokenA,path,200,record('invoice',amount,'INV',cert.id));const cash=await call(tokenA,path,200,record('cash',50,'CASH'));const allocation=record('allocation',50,'ALLOC',invoice.id,cash.id),key=op();const first=await call(tokenA,path,200,allocation,'POST',key);assert.deepEqual(await call(tokenA,path,200,allocation,'POST',key),first);await call(tokenA,path,422,record('allocation',1,'OVER',invoice.id,cash.id));const read=await call(tokenB,path);assert.equal(read.summary.amounts.invoice_outstanding,String(amount-50));assert.equal(read.summary.payment_authorized,false);assert.equal(read.can_write,false);await call(tokenD,path,403);await call(tokenB,path,403,record('claim',1,'DENIED'));
 }
 const own=await call(tokenB,'workforce?startDate=2026-12-06');assert.equal(own.items.length,1);assert.equal(own.items[0].person_id,member);await call(tokenB,'workforce?startDate=2026-12-06&scope=granted',403);await call(tokenD,'workforce?startDate=2026-12-06',403);
 const day={work_date:'2026-12-06',expected_revision:0,capacity_minutes:480,leave_minutes:120};await call(tokenA,'workforce',200,day);await call(tokenB,'workforce',400,{...day,leave_minutes:481});
 await pool.query('INSERT INTO dice_project_execution.workforce_grants(planner_id,person_id,granted_by) VALUES($1,$2,$2)',[member,actor]);const shared=await call(tokenB,'workforce?startDate=2026-12-06&scope=granted');const otherDay=shared.items.find(x=>x.person_id===actor).days[0];assert.equal(otherDay.available_minutes,360);assert.equal(Object.hasOwn(otherDay,'own_allocations'),false);assert.equal(shared.leave_status,'declared_not_hr_approved');
 await pool.query('DELETE FROM dice_project_execution.workforce_grants WHERE planner_id=$1 AND person_id=$2',[member,actor]);await call(tokenB,'workforce?startDate=2026-12-06&scope=granted',403);
 // Positive and unknown utilization inputs through actual service routes.
 // Dedicated fixture periods, not fabricated capacity in production.
 const phase=(await call(tokenA,'phases')).items.find(x=>x.name==='Lead integrated phase');
 assert.ok(phase);
 await call(tokenA,'intake',200,{expected_revision:0,color:'#2563EB',start_date:'2026-11-01',billable:true,reason:'Synthetic charge classification'},'PATCH');
 const work=async(date,kind,minutes)=>{
  const payload={phase_id:phase.id,person_id:member,work_date:date,kind,minutes,note:'Synthetic utilization record',reason:'Fixture'};
  const row=await call(kind==='allocation'?tokenA:tokenB,'work-records',200,payload);
  if(kind==='actual'){
   const change={expected_revision:row.revision,minutes,note:payload.note,state:'submitted',reason:'Fixture submit'};
   const submitted=await call(tokenB,'work-records/'+row.id,200,change,'PATCH');
   await call(tokenA,'work-records/'+row.id,200,{...change,expected_revision:submitted.revision,state:'approved',reason:'Fixture approve'},'PATCH')
  }
 };
 await call(tokenB,'workforce',200,{work_date:'2026-12-06',expected_revision:0,capacity_minutes:480,leave_minutes:60});
 await work('2026-12-06','allocation',540);await work('2026-12-06','actual',180);
 const dayResult=(await call(tokenB,'workforce?startDate=2026-12-06')).items[0].days[0];
 assert.equal(dayResult.available_minutes,420);assert.equal(dayResult.planned_minutes,540);assert.equal(dayResult.approved_minutes,180);assert.equal(dayResult.excess_minutes,120);
 for(let i=1;i<=30;i++)await call(tokenB,'workforce',200,{work_date:'2026-11-'+String(i).padStart(2,'0'),expected_revision:0,capacity_minutes:60,leave_minutes:0});
 await work('2026-11-15','actual',900);
 const utilization=await call(tokenB,'utilization?startMonth=2026-11&months=2');assert.equal(utilization.scope,'own_active_accessible_projects');
 assert.deepEqual(utilization.rows.map(r=>[r.approved_minutes,r.billable_minutes,r.available_minutes,r.coverage_days,r.approved_utilization_percent]),[[900,900,1800,30,50],[180,180,null,1,null]]);
 assert.equal(utilization.totals.approved_minutes,1080);assert.equal(utilization.totals.available_minutes,null);
 assert.equal((await call(tokenA,'utilization?startMonth=2026-11&months=2')).totals.approved_minutes,0);
 await call(tokenD,'utilization?startMonth=2026-11&months=2',403);await call(tokenB,'utilization?startMonth=2026-11&months=13',400);await call(tokenB,'utilization?startMonth=2026-11&months=2&person_id='+encodeURIComponent(actor),400);
 await call(tokenB,'utilization?startMonth=2026-11&months=2&scope=granted',403);
 await pool.query('INSERT INTO dice_project_execution.workforce_grants(planner_id,person_id,granted_by) VALUES($1,$2,$2)',[member,actor]);
 const aggregate=await call(tokenB,'utilization?startMonth=2026-11&months=2&scope=granted');assert.equal(aggregate.scope,'granted_active_project_aggregate');assert.equal(aggregate.authorized_people,2);assert.equal(aggregate.rows[0].calendar_days,60);assert.equal(aggregate.rows[0].coverage_days,30);assert.equal(aggregate.totals.approved_minutes,1080);assert.equal(aggregate.totals.available_minutes,null);assert.ok(!JSON.stringify(aggregate).includes(actor));assert.ok(!JSON.stringify(aggregate).includes(member));
 await pool.query('DELETE FROM dice_project_execution.workforce_grants WHERE planner_id=$1 AND person_id=$2',[member,actor]);await call(tokenB,'utilization?startMonth=2026-11&months=2&scope=granted',403);
 console.log('PASS UTILIZATION_GRANTED_DB explicit roster, person-day coverage, aggregate-only privacy, and grant revocation');
 console.log('PASS UTILIZATION_DB approved records, full and incomplete capacity, positive daily overbooking, exact monthly totals and scope');
 // Leave the synthetic finance reader grant for the actual browser check; revoke it there.
 console.log('PASS V020_POLICY authenticated finance incoming/outgoing reported ledgers, partial settlement, idempotency, role denial, workforce declaration, planner scope and revocation');
 return {inContract:inContract.id,async grantWorkforce(){await pool.query('INSERT INTO dice_project_execution.workforce_grants(planner_id,person_id,granted_by) VALUES($1,$2,$2)',[member,actor])},async revokeWorkforce(){await pool.query('DELETE FROM dice_project_execution.workforce_grants WHERE planner_id=$1 AND person_id=$2',[member,actor])},async revokeReader(){await pool.query('DELETE FROM dice_project_execution.finance_grants WHERE project_id=$1 AND user_id=$2',[project,member]);await call(tokenB,'contract-drafts',403)}};
}
