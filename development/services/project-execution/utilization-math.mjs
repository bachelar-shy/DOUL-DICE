// Scoped approved-work analytics. Not an inferred Monograph billing formula.
export function monthRange(startMonth,months){
 if(typeof startMonth!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth)||!Number.isInteger(months)||months<1||months>12||startMonth<'1900-01')throw RangeError('Invalid month range');
 const [y,m]=startMonth.split('-').map(Number),begin=y*12+m-1,end=begin+months;
 if(end>=10000*12)throw RangeError('Invalid month range');
 const label=i=>String(Math.floor(i/12)).padStart(4,'0')+'-'+String(i%12+1).padStart(2,'0');
 const rows=Array.from({length:months},(_,i)=>{const n=begin+i,a=label(n)+'-01',b=label(n+1)+'-01';return {month:label(n),calendar_days:(Date.parse(b)-Date.parse(a))/86400000}});
 return {start_date:startMonth+'-01',end_date_exclusive:label(end)+'-01',months:rows};
}
const percent=(n,d)=>d==null||d===0?null:Math.round(n/d*10000)/100;
const bounded=(v,max)=>{const n=Number(v);if(v==null||!Number.isSafeInteger(n)||n<0||n>max)throw RangeError('Invalid monthly total');return n};
export function monthlyUtilization(range,work,capacity,people=1){
 if(!Number.isInteger(people)||people<1||people>201)throw RangeError("Invalid authorized roster");
 const rows=range.months.map(({month,calendar_days})=>{
  const days=calendar_days*people,max=days*1440,values=work.find(r=>r.month===month),cap=capacity.find(r=>r.month===month);
  const billable=bounded(values?.billable_minutes??0,max),nonbillable=bounded(values?.nonbillable_minutes??0,max),unknown=bounded(values?.unknown_minutes??0,max),approved=billable+nonbillable+unknown;
  if(approved>max)throw RangeError('Work exceeds daily bounds');
  const coverage=bounded(cap?.coverage_days??0,days),available=bounded(cap?.available_minutes??0,max);
  if(available>coverage*1440)throw RangeError('Capacity exceeds coverage');
  const complete=coverage===days,denominator=complete?available:null;
  return {month,calendar_days:days,coverage_days:coverage,available_minutes:denominator,declared_available_minutes:available,approved_minutes:approved,billable_minutes:billable,nonbillable_minutes:nonbillable,unknown_minutes:unknown,approved_utilization_percent:percent(approved,denominator),declared_billable_share_percent:unknown===0?percent(billable,approved):null}
 });
 const totals=Object.fromEntries(['calendar_days','coverage_days','declared_available_minutes','approved_minutes','billable_minutes','nonbillable_minutes','unknown_minutes'].map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]));
 totals.available_minutes=totals.coverage_days===totals.calendar_days?totals.declared_available_minutes:null;
 totals.approved_utilization_percent=percent(totals.approved_minutes,totals.available_minutes);
 totals.declared_billable_share_percent=totals.unknown_minutes===0?percent(totals.billable_minutes,totals.approved_minutes):null;
 return {rows,totals}
}

// Personal logged time only. Deduct explicitly excluded leave once, including
// it in the raw ledger. Do not change the separate approved/capacity ratio.
export function personalLoggedUtilization(range,work){
 const summarize=(logged,billable,unclassified,excluded)=>{
  const eligible=logged-excluded;
  if(billable+unclassified>eligible)throw RangeError('Inconsistent logged totals');
  return {logged_minutes:logged,billable_minutes:billable,unclassified_minutes:unclassified,
   excluded_minutes:excluded,eligible_minutes:eligible,nonbillable_minutes:eligible-billable-unclassified,
   utilization_percent:unclassified?null:percent(billable,eligible)};
 };
 const rows=range.months.map(({month,calendar_days})=>{
  const item=work.find(r=>r.month===month);
  const values=['logged_minutes','logged_billable_minutes','logged_unclassified_minutes'].map(k=>item?bounded(item[k],calendar_days*1440):0);
  return {month,...summarize(...values,bounded(item?.logged_excluded_minutes??0,calendar_days*1440))};
 });
 const sum=k=>rows.reduce((a,r)=>a+r[k],0);
 return {basis:'own_nonvoid_active_current_project_flags',rows,totals:summarize(sum('logged_minutes'),sum('billable_minutes'),sum('unclassified_minutes'),sum('excluded_minutes'))};
}
