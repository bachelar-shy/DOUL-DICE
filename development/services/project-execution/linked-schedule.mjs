// Local operational scheduling policy. Never change contractual dates, work
// packages, source Tasks, immutable baselines or financial records.
import {createHash} from 'node:crypto';
import {snapshot} from './baselines.mjs';
const day=86400000;
const invalid=()=>Object.assign(Error('Linked schedule cannot be shifted'),{status:422});
const delta=(a,b)=>a&&b?(Date.parse(b)-Date.parse(a))/day:0;
function shift(value,days){
 if(!value)return null;
 const next=new Date(Date.parse(value)+days*day);
 if(!Number.isFinite(next.getTime())||next.getUTCFullYear()<1900||next.getUTCFullYear()>9999)throw invalid();
 return next.toISOString().slice(0,10)
}
export function linkedChanges(plan,links,id,edit){
 const phases=new Map(plan.phases.map(p=>[p.id,p])),root=phases.get(id);
 if(!root||root.revision!==edit.expected_revision)throw Object.assign(Error('Refresh plan'),{status:409});
 if(!root.forecast_finish||!edit.forecast_finish||root.state==='complete')throw invalid();
 const days=delta(root.forecast_finish,edit.forecast_finish);
 if(!days)throw invalid();
 // A phase linked to the edited predecessor follows its finish by the
 // same number of calendar days, preserving lag and duration recursively.
 const children=new Map(),queue=[id],seen=new Set(),changes=[];
 for(const {phase_id,linked_phase_id} of links){
  if(!linked_phase_id)continue;
  if(!children.has(linked_phase_id))children.set(linked_phase_id,[]);
  children.get(linked_phase_id).push(phase_id)
 }
 for(const key of queue){
  if(seen.has(key))throw invalid();
  seen.add(key);
  const phase=phases.get(key);
  if(!phase)throw invalid();
  if(key!==id){
   if(phase.state==='complete'||phase.state==='on_hold')continue;
   if(!phase.forecast_start||!phase.forecast_finish)throw invalid();
   changes.push({kind:'phase',item:phase,start:shift(phase.forecast_start,days),finish:shift(phase.forecast_finish,days)})
  }
  queue.push(...(children.get(key)??[]));
  for(const n of plan.nodes){
   if(n.phase_id!==key||n.kind!=='milestone'||!n.forecast_finish||['complete','on_hold'].includes(n.state))continue;
   // A resized phase is not translated as a whole. Only milestones at its
   // finish follow that boundary. Downstream phases move in their entirety.
   if(key===id&&n.forecast_finish!==root.forecast_finish)continue;
   changes.push({kind:'milestone',item:n,start:null,finish:shift(n.forecast_finish,days)})
  }
 }
 return {days,changes}
}
export async function schedulePreview(c,actor,project,id,edit){
 const plan=await snapshot(c,project);
 // Link metadata comes from the protected phase fee plan. Recheck even
 // on replay; never return financial data to the client.
 const grant=await c.query('SELECT 1 FROM dice_project_execution.finance_grants WHERE project_id=$1 AND user_id=$2',[project,actor]);
 if(!grant.rowCount)throw Object.assign(Error('Schedule links unavailable'),{status:403});
 const {rows:links}=await c.query('SELECT DISTINCT ON (phase_id) phase_id,linked_phase_id,revision FROM dice_project_execution.phase_fee_versions WHERE project_id=$1 ORDER BY phase_id,revision DESC',[project]);
 const {days,changes}=linkedChanges(plan,links,id,edit);
 const hash=createHash('sha256').update(JSON.stringify([project,actor,id,edit.expected_revision,edit.forecast_start,edit.forecast_finish,plan,links])).digest('hex');
 const preview={hash,days,items:changes.map(({kind,item,start,finish})=>({kind,id:item.id,name:item.name,from_start:item.forecast_start,from_finish:item.forecast_finish,start,finish}))};
 return {preview,changes}
}
