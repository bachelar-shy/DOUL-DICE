import assert from 'node:assert/strict';
import {createExecutionOverview,executionOverviewRoute} from '../services/project-execution/overview.mjs';
import {createExecutionPhases} from '../services/project-execution/phases.mjs';
import {createExecutionPlan} from '../services/project-execution/plan.mjs';
const rejects=(p,status)=>assert.rejects(p,{status});
const counts=(items,key,values)=>Object.fromEntries(values.map(v=>[v,items.filter(x=>x[key]===v).length]));
export async function checkExecutionOverview({runtimePool,manager,member,admin,outsider,disabled,P,Q,k3,k4}){
 const view=createExecutionOverview(runtimePool),date='2027-02-01';
 const phases=(await createExecutionPhases(runtimePool).list(member,P,{limit:50})).items;
 const nodes=(await createExecutionPlan(runtimePool).list(member,P,{limit:50})).items;
 const docs=(await k3.d.list(member,P,{limit:50})).items,issues=(await k3.issues.list(member,P,{limit:50})).items;
 const state=['planned','active','on_hold','complete'];
 const summary=await view.summary(member,P,date);
 assert.deepEqual(summary.phases,counts(phases,'state',state));
 assert.deepEqual(summary.plan_nodes,counts(nodes,'state',state));
 assert.equal(summary.milestones.past_forecast,nodes.filter(x=>x.kind==='milestone'&&x.forecast_finish!==null&&x.forecast_finish<date&&x.state!=='complete').length);
 assert.equal(summary.milestones.undated,nodes.filter(x=>x.kind==='milestone'&&x.forecast_finish===null).length);
 assert.deepEqual(summary.deliverables,counts(docs,'review_state',['not_registered','pending','pass','rework','reject']));
 assert.deepEqual(summary.issues,counts(issues,'state',['open','in_progress','resolved','verified','cancelled']));
 assert.equal(summary.issues_past_due,issues.filter(x=>x.due_date!==null&&x.due_date<date&&!['verified','cancelled'].includes(x.state)).length);
 assert.equal(summary.financial_status,'unavailable');assert.equal(summary.external_release_status,'unavailable');
 assert.equal(summary.native_source_status,'not_included');
 assert.deepEqual(await view.summary(manager,P,date),summary);
 await rejects(view.summary(admin,P,date),403);await rejects(view.summary(outsider,P,date),403);await rejects(view.summary(member,Q,date),403);
 await rejects(view.summary(member,P,'2026-02-30'),400);
 const routed=await executionOverviewRoute(view,{actor:member,method:'GET',url:new URL('http://fixture/api/projects/'+P+'/execution/dashboard?asOf='+date)});
 assert.deepEqual(routed,summary);
 console.log('PASS K30 scoped exact latest-state dashboard, forecast exceptions, no native or financial disclosure');
 const start='2026-12-06',weekly=await view.weekly(member,P,start);
 assert.equal(weekly.scope,'own');assert.deepEqual(weekly.items.map(x=>x.person_id),[member]);assert.equal(weekly.items[0].days.length,7);
 assert.equal(weekly.end_date_exclusive,'2026-12-13');
 const own=weekly.items[0].days.find(x=>x.date==='2026-12-07');
 assert.equal(own.planned_minutes,360);assert.equal(own.approved_minutes,330);assert.equal(own.submitted_minutes,null);
 assert.ok(weekly.items[0].days.every(d=>d.available_minutes===null));
 assert.equal(weekly.availability_status,'not_recorded');
 const all=await view.weekly(manager,P,start);
 assert.equal(all.scope,'active_project_members');assert.ok(all.items.some(x=>x.person_id===manager));assert.ok(!all.items.some(x=>x.person_id===disabled||x.person_id===outsider));
 assert.deepEqual(all.items.find(x=>x.person_id===member),weekly.items[0]);
 const managerDay=all.items.find(x=>x.person_id===manager).days.find(x=>x.date==='2026-12-07');
 assert.equal(managerDay.submitted_minutes,300);assert.equal(managerDay.approved_minutes,null);
 // The other project has an unsubmitted actual record. It cannot appear in P,
 // and drafts are excluded from the planner even on their own project.
 const other=await view.weekly(manager,Q,start);
 assert.ok(!other.items.some(x=>x.person_id===member));
 assert.equal(other.items.find(x=>x.person_id===manager).days.find(x=>x.date==='2026-12-07').approved_minutes,null);
 assert.equal(other.items.find(x=>x.person_id===manager).days.find(x=>x.date==='2026-12-07').submitted_minutes,null);
 await rejects(view.weekly(member,Q,start),403);await rejects(view.weekly(outsider,P,start),403);
 await rejects(view.weekly(member,P,'2026-02-30'),400);
 const routedWeek=await executionOverviewRoute(view,{actor:member,method:'GET',url:new URL('http://fixture/api/projects/'+P+'/execution/weekly-staffing?startDate='+start)});
 assert.deepEqual(routedWeek,weekly);
 console.log('PASS K31 weekly recorded plan and approved/submitted minutes, own/manager scope, no invented availability or draft totals');
 return {view,date,start,summary,weekly}
}
