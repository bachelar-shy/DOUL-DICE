// Exact integer arithmetic. Hours use whole minutes; percent uses basis points.
// Fee, effective rate and source are explicit; no compensation or actual work.
export function plannedTeamItem({person_id,mode,amount,rate,budget}){
 const fee=BigInt(budget),bill=BigInt(rate);
 if(bill<=0n||fee<0n||!Number.isSafeInteger(amount)||amount<0||!['minutes','basis_points'].includes(mode))throw RangeError('Invalid team plan input');
 if(mode==='basis_points'&&amount>10000||mode==='minutes'&&amount>6000000)throw RangeError('Team plan bound exceeded');
 const n=BigInt(amount),budgetMinor=mode==='minutes'?(bill*n+30n)/60n:(fee*n+5000n)/10000n;
 const minutes=mode==='minutes'?n:(budgetMinor*60n+bill/2n)/bill;
 if(minutes>6000000n||budgetMinor>fee)throw RangeError('Team plan exceeds phase bound');
 return {person_id,mode,amount,planned_minutes:Number(minutes),budget_minor:budgetMinor.toString()}
}
