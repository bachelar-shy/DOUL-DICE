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
