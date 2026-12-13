// Synthetic query results for the actual management route and service. No SQL execution.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createExecutionManagement,executionManagementRoute} from '../services/project-execution/management.mjs';

export const project=randomUUID(),a=randomUUID(),b=randomUUID();
export function fixture({plan='fixed',grant=true,dates=true,hasWork=true,types=['fixed','hourly'],tables=true}={}){
 const queries=[];
 const phases=[a,b].map((id,i)=>({id,name:'Phase '+i,forecast_start:dates?'2023-11-01':null,forecast_finish:dates?'2024-03-22':null}));
 const client={async query(sql,args){
  queries.push(sql);
  const rows=(...rows)=>({rows});
  if(sql.startsWith('SELECT u.id,u.name'))return rows({id:'member',role:'employee'});
  if(sql.startsWith('SELECT p.id,p.code'))return rows({id:project,role:'member'});
  if(sql.startsWith('SELECT version FROM'))return rows(...Array.from({length:8},(_,i)=>({version:i+1})));
  if(sql.startsWith('SELECT to_regclass'))return rows({ready:!sql.includes('project_fee_versions')||tables,team:false,intake:true});
  if(sql.startsWith('SELECT capability'))return grant?rows({capability:'reader'}):rows();
  if(sql.startsWith('SELECT DISTINCT ON(record_id)'))return rows(...[a,b].map(record_id=>({record_id,revision:1,recorded_at:0,payload:{budget_minor:'10000',bill_rate_minor:'600',currency:'USD',scale:2}})));
  if(sql.startsWith('SELECT id,name,forecast_start'))return rows(...phases);
  if(sql.includes('FROM dice_project_execution.work_records'))return dates&&hasWork?rows(...[a,b].map((phase_id,i)=>({phase_id,month:'2023-12',approved_minutes:String((i+1)*60),planned_minutes:'30',eligible:'15',unclassified:'0'}))):rows();
  if(sql.startsWith('SELECT h.id,v.currency'))return rows({currency:'USD',scale:2,tax_basis:'net',has_invoice:true});
  if(sql.startsWith('SELECT to_char(r.event_date'))return dates?rows({month:'2024-04',currency:'USD',scale:2,tax_basis:'net',net_minor:'4500'}):rows();
  if(sql.startsWith('SELECT billable FROM'))return rows({billable:true});
  if(sql.startsWith('SELECT fee_type FROM'))return plan?rows({fee_type:plan}):rows();
  if(sql.startsWith('SELECT DISTINCT ON(phase_id) phase_id,fee_type')){
   assert.equal(args[0],project);
   return rows(...types.map((fee_type,i)=>({phase_id:[a,b][i],fee_type})).filter(r=>args[1].includes(r.phase_id)));
  }
  throw Error('Unexpected query '+sql);
 }};
 const service=createExecutionManagement(null,{transaction:fn=>fn(client)});
 const get=query=>executionManagementRoute(service,{actor:'member',method:'GET',url:new URL('http://127.0.0.1/api/projects/'+project+'/execution/management/performance?'+query)});
 return {get,queries};
}
