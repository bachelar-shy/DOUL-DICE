// Exact minor-unit arithmetic. Rates are declared scenario rates, not payroll.
// A missing rate on nonzero hours makes the corresponding result unknown.
export const moneyValue=(minutes,rate)=>{
 if(!Number.isSafeInteger(minutes)||minutes<0)throw Error('Invalid minutes');
 if(minutes===0)return '0';if(rate===null||rate===undefined)return null;
 return ((BigInt(minutes)*BigInt(rate)+30n)/60n).toString()
};
export const ratio=(n,d)=>n==null||d==null||BigInt(d)===0n?null:Number(BigInt(n)*10000n/BigInt(d))/100;
export function phaseEstimate({budget,approved_minutes,planned_minutes}){
 const b=budget??{},approved=approved_minutes??0,planned=planned_minutes??0,fee=moneyValue(approved,b.bill_rate_minor),cost=moneyValue(approved,b.cost_rate_minor),future=moneyValue(planned,b.cost_rate_minor);
 return {budget_minor:b.budget_minor??null,approved_minutes:approved,planned_minutes:planned,logged_value_minor:fee,estimated_labor_cost_minor:cost,planned_labor_cost_minor:future,fee_used_percent:ratio(fee,b.budget_minor),estimated_labor_margin_minor:fee==null||cost==null?null:(BigInt(fee)-BigInt(cost)).toString()}
}
export function weeklyUtilization(days){
 const known=days.every(d=>d.available_minutes!=null);
 const available=known?days.reduce((n,d)=>n+d.available_minutes,0):null,planned=days.reduce((n,d)=>n+(d.planned_minutes??0),0),approved=days.reduce((n,d)=>n+(d.approved_minutes??0),0);
 return {available_minutes:available,planned_minutes:planned,approved_minutes:approved,coverage_days:days.filter(d=>d.available_minutes!=null).length,planned_percent:ratio(planned,available),approved_project_percent:ratio(approved,available)}
}
// Prevent formula interpretation by spreadsheet applications. All cells quoted.
export const csvCell=v=>'"'+String(v??'').replace(/^[\s\u0000-\u001f]*[=+\-@]/u,m=>"'"+m).replace(/"/g,'""')+'"';
export const csvRows=rows=>rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';

// Read-only cumulative projection of existing monthly work and invoice facts.
// Optional independent calendar-day scenario; never an approved baseline or reservation.
// Calculate rounded money from each phase's cumulative minutes, not a sum of
// separately rounded monthly values. Missing rate on nonzero time is unknown.
export function cumulativePerformance({phases,budgets,work,invoices,invoiceCoverage,teamPlans=null,projectBillable=null,maxMonths=120}){
 const byId=new Map(phases.map(p=>[p.id,p])),byBudget=new Map(budgets.map(b=>[b.record_id,b.payload]));
 const basis=budgets[0]?.payload??null,same=b=>basis&&b.currency===basis.currency&&b.scale===basis.scale;
 const moneyBasis=Boolean(basis)&&budgets.every(b=>same(b.payload));
 const budget=moneyBasis&&phases.length>0&&phases.every(p=>byBudget.has(p.id))?phases.reduce((s,p)=>s+BigInt(byBudget.get(p.id).budget_minor),0n).toString():null;
 const invoiceKnown=moneyBasis&&invoiceCoverage===true&&invoices.every(r=>r.currency===basis.currency&&r.scale===basis.scale&&r.tax_basis==='net');
 const month=v=>{const m=String(v??'').match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);if(!m||+m[2]<1||+m[2]>12||+m[1]<1900)throw Error('Invalid performance month');return +m[1]*12+(+m[2]-1)};
 const label=n=>String(Math.floor(n/12)).padStart(4,'0')+'-'+String(n%12+1).padStart(2,'0');
 const dated=phases.flatMap(p=>[p.forecast_start,p.forecast_finish].filter(Boolean)).map(month);
 const workByMonth=new Map(),invoiceByMonth=new Map();
 for(const r of work){if(!byId.has(r.phase_id))throw Error('Unknown work phase');const m=month(r.month),a=BigInt(r.approved_minutes),s=BigInt(r.planned_minutes);if(a<0n||s<0n)throw Error('Negative time');dated.push(m);const w=workByMonth.get(m)??[];w.push({phase_id:r.phase_id,a,s});workByMonth.set(m,w)}
 // Only use financial period observations when they are eligible for the
 // displayed currency; otherwise they cannot create a misleading series.
 if(invoiceKnown)for(const r of invoices){const m=month(r.month);dated.push(m);invoiceByMonth.set(m,(invoiceByMonth.get(m)??0n)+BigInt(r.net_minor))}
 // Date-only UTC arithmetic avoids local timezone/DST drift. End dates are
 // inclusive. No invented dates or extrapolated amounts for incomplete phases.
 const day=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?BigInt(+d/86400000):null};
 const schedule=phases.map(p=>({id:p.id,start:day(p.forecast_start),end:day(p.forecast_finish)}));
 const completeDates=schedule.filter(p=>p.start!==null&&p.end!==null&&p.start<=p.end);
 const scenarioReady=budget!==null&&schedule.length>0&&completeDates.length===schedule.length;
 const scenario={available:scenarioReady,method:'linear_calendar_days_inclusive',status:scenarioReady?'illustrative_not_approved':budget===null?'incomplete_budget':'incomplete_dates',dated_phases:completeDates.length,total_phases:phases.length};
 // An explicitly saved team allocation is a planned-hours quantity, not a dated
 // baseline. Require all phases, current budget revisions and valid forecast dates.
 const budgetRevs=new Map(budgets.map(b=>[b.record_id,b.revision]));
 const teamByPhase=new Map((teamPlans??[]).map(r=>[r.phase_id,r]));
 const teamMinutes=new Map();
 let stale=0,invalid=0;
 for(const p of phases){
  const r=teamByPhase.get(p.id);if(!r)continue;
  if(budgetRevs.get(p.id)==null||String(r.budget_revision)!==String(budgetRevs.get(p.id))){stale++;continue}
  if(!Array.isArray(r.items)||r.items.length>201||r.items.some(x=>!Number.isSafeInteger(x.planned_minutes)||x.planned_minutes<0||x.planned_minutes>6000000)){invalid++;continue}
  teamMinutes.set(p.id,r.items.reduce((n,x)=>n+BigInt(x.planned_minutes),0n))
 }
 const hoursReady=phases.length>0&&teamMinutes.size===phases.length&&completeDates.length===phases.length;
 const hoursScenario={available:hoursReady,method:'saved_team_minutes_linear_forecast_calendar_days',status:hoursReady?'illustrative_not_approved':teamPlans===null?'unavailable':invalid?'invalid_team_plan':stale?'stale_budget_revision':teamMinutes.size!==phases.length||!phases.length?'incomplete_team_plan':'incomplete_dates',planned_phases:teamMinutes.size,total_phases:phases.length,stale_phases:stale};
 const result={project_charge_class:projectBillable===true?'billable':projectBillable===false?'nonbillable':'unknown',charge_class_basis:'current_project_declaration_not_work_record_billing',hours_scenario:hoursScenario,basis:moneyBasis?{currency:basis.currency,scale:basis.scale}:null,budget_minor:budget,planned_time_series_available:false,fee_scenario:scenario,invoice_coverage:invoiceKnown,points:[],valuation:'current_declared_blended_rates',status:'recorded_cumulative_not_source_formula'};
 if(!dated.length)return result;
 const start=Math.min(...dated),end=Math.max(...dated);
 if(end-start+1>maxMonths)return {...result,fee_scenario:{...scenario,available:false,status:'range_exceeds_bound'},hours_scenario:{...hoursScenario,available:false,status:'range_exceeds_bound'},status:'range_exceeds_bound'};
 const scenarioAt=(m,kind='fee')=>{
  if(kind==='fee'?!scenarioReady:!hoursReady)return null;
  const cutoff=BigInt(Date.UTC(Math.floor(m/12),m%12+1,1)/86400000)-1n;
  let sum=0n;
  for(const p of completeDates){
   const length=p.end-p.start+1n;
   const elapsed=cutoff<p.start?0n:cutoff>=p.end?length:cutoff-p.start+1n;
   const amount=kind==='fee'?BigInt(byBudget.get(p.id).budget_minor):teamMinutes.get(p.id);
   // Cumulative floor per phase: exact full budget at finish, monotonic,
   // no accumulation of separately rounded monthly amounts.
   sum+=amount*elapsed/length;
  }
  return sum.toString()
 };
 const accum=new Map(phases.map(p=>[p.id,{a:0n,s:0n}]));
 let net=0n;
 const value=key=>{if(!moneyBasis)return null;let total=0n;for(const [id,minutes] of accum){const n=minutes[key],rate=byBudget.get(id)?.bill_rate_minor;if(n===0n)continue;if(rate==null)return null;total+=(n*BigInt(rate)+30n)/60n}return total.toString()};
 for(let m=start;m<=end;m++){
  for(const r of workByMonth.get(m)??[]){const v=accum.get(r.phase_id);v.a+=r.a;v.s+=r.s}
  net+=invoiceByMonth.get(m)??0n;
  const sum=key=>[...accum.values()].reduce((n,r)=>n+r[key],0n).toString();
  result.points.push({month:label(m),staffed_minutes:sum('s'),logged_minutes:sum('a'),staffed_minor:value('s'),logged_minor:value('a'),invoiced_minor:invoiceKnown?net.toString():null,scenario_fee_minor:scenarioAt(m),scenario_hours_minutes:scenarioAt(m,'hours')});
 }
 return result
}
