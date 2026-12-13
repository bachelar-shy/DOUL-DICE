// Fail-closed transport outcome contract. No SMTP/API call or implicit resend.
// Existing fixture queue deliberately remains incapable of live delivery.
const fail=()=>Object.assign(Error('Invalid send outcome'),{status:422});
const allowed=['accepted','rejected','unknown'];
export function normalizeSendOutcome({outcome,receiptId=null,recipients,results}={}){
 if(!allowed.includes(outcome)||!Array.isArray(recipients)||!recipients.length||recipients.length>100||recipients.some(x=>typeof x!=='string'||!x.length)||new Set(recipients).size!==recipients.length||!Array.isArray(results)||results.length>recipients.length)throw fail();
 const keys=new Set(recipients),seen=new Set();
 const dispositions=[];
 for(const r of results){if(!keys.has(r.recipientKey)||seen.has(r.recipientKey)||!allowed.includes(r.outcome))throw fail();seen.add(r.recipientKey);dispositions.push({recipientKey:r.recipientKey,outcome:r.outcome})}
 for(const k of keys)if(!seen.has(k))dispositions.push({recipientKey:k,outcome:'unknown'});
 if(receiptId!==null&&(typeof receiptId!=='string'||!receiptId||receiptId.length>500||/[\x00-\x1f\x7f]/.test(receiptId)))throw fail();
 if(outcome==='accepted'&&receiptId===null)throw fail();
 if(outcome==='rejected'&&dispositions.some(x=>x.outcome==='accepted'))throw fail();
 return {state:outcome==='unknown'||dispositions.some(x=>x.outcome==='unknown')?'reconcile_required':outcome,receiptId,recipientOutcomes:dispositions,mayAutomaticallyResend:false}
}
