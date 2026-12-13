import {uuid,exact,str,bad,fail} from './v4-common.mjs';

// Fees include markup. Round once per line to the nearest minor unit, halves up.
export function lineTotal(line){
 const net=BigInt(line.net_minor);
 return net+(net*BigInt(line.markup_bps)+5000n)/10000n
}
export function allocationTotals(plan){
 const result={};
 for(const kind of ['consultants','direct']){
  const lines=plan.allocations.filter(l=>l.kind===kind);
  const sum=lines.reduce((n,l)=>n+lineTotal(l),0n),remaining=BigInt(plan[kind+'_minor'])-sum;
  if(remaining<0n)throw fail(422,'Allocation exceeds allowance');
  result[kind]={allocated_minor:String(sum),unallocated_minor:String(remaining),lines:lines.length};
 }
 return result
}
export function normalizeAllocations(lines){
 if(!Array.isArray(lines)||lines.length>200)throw bad();
 const seen=new Set();
 return lines.map(l=>{
  exact(l,['kind','party_id','phase_id','description','net_minor','markup_bps']);
  if(!['consultants','direct'].includes(l.kind)||typeof l.net_minor!=='string'||!/^(0|[1-9][0-9]{0,29})$/.test(l.net_minor)
    ||!Number.isSafeInteger(l.markup_bps)||l.markup_bps<0||l.markup_bps>100000)throw bad();
  const phase_id=l.phase_id===null?null:uuid(l.phase_id),party_id=l.kind==='consultants'?uuid(l.party_id):null;
  if(l.kind==='direct'&&l.party_id!==null)throw bad();
  const description=str(l.description,120,l.kind==='consultants');
  const key=JSON.stringify([l.kind,phase_id,party_id,description.toLowerCase()]);
  if(seen.has(key))throw fail(422,'Duplicate fee allocation');
  seen.add(key);
  return {kind:l.kind,phase_id,party_id,description,net_minor:l.net_minor,markup_bps:l.markup_bps}
 })
}
export async function linkedConsultants(c,project){
 const {rows}=await c.query(`SELECT x.party_id,h.code,v.display_name
  FROM (SELECT DISTINCT ON(party_id) party_id,active FROM dice_project_execution.project_party_versions
    WHERE project_id=$1 AND party_role='consultant' ORDER BY party_id,revision DESC)x
  JOIN dice_project_execution.firm_parties h ON h.id=x.party_id
  JOIN LATERAL(SELECT active,is_consultant,display_name FROM dice_project_execution.firm_party_versions
    WHERE party_id=x.party_id ORDER BY revision DESC LIMIT 1)v ON true
  WHERE x.active AND v.active AND v.is_consultant ORDER BY h.code`,[project]);
 return rows
}
export async function allocationColumn(c,project,values,prior){
 const lines=values.allocations??prior?.allocations??[];
 if(!lines.length)return {};
 if(prior?.allocations?.length&&(prior.currency!==values.currency||prior.scale!==values.scale))throw fail(422,'Remove allocations before changing currency');
 allocationTotals({...values,allocations:lines});
 const ids=[...new Set(lines.map(l=>l.phase_id).filter(Boolean))];
 if(ids.length){
  const phases=await c.query("SELECT id FROM dice_project_execution.phases WHERE project_id=$1 AND id=ANY($2::uuid[]) AND state<>'retired' FOR SHARE",[project,ids]);
  if(phases.rows.length!==ids.length)throw fail(422,'Invalid allocation phase')
 }
 const linked=new Set((await linkedConsultants(c,project)).map(r=>r.party_id));
 for(const line of lines)if(line.party_id&&!linked.has(line.party_id))throw fail(422,'Consultant must be active and linked to this project');
 return {allocations:JSON.stringify(lines)}
}
