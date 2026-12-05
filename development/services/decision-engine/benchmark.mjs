// Offline evaluation of already adjudicated labels and already supplied scores.
// Unknown reference labels are excluded, abstentions remain visible. No inference.
import {WORK_CRITERIA,evaluateWorkJudgments} from './work-judgment.mjs';
const ids=WORK_CRITERIA.map(x=>x.id);
const ratio=(a,b)=>b?a/b:null;
const blank=()=>({positive:0,negative:0,unknown:0,tp:0,fp:0,tn:0,fn:0,abstain_positive:0,abstain_negative:0});
function summarize(c){return {...c,precision:ratio(c.tp,c.tp+c.fp),recall:ratio(c.tp,c.positive),coverage:ratio(c.tp+c.fp+c.tn+c.fn,c.positive+c.negative),false_negative_rate:ratio(c.fn,c.positive)}}
export function evaluateBenchmark(cases,{threshold=.85}={}){
 if(!Array.isArray(cases)||!cases.length||cases.length>10000)throw TypeError('Invalid benchmark');
 const seen=new Set(),counts=Object.fromEntries(ids.map(id=>[id,blank()])),slices={ko:0,vi:0,en:0};
 let falseSuppression=0,positiveWork=0,contradictions=0;
 for(const row of cases){
  if(!row||typeof row.id!=='string'||!row.id||seen.has(row.id)||!Object.hasOwn(slices,row.language)||!row.expected||typeof row.expected!=='object'||Array.isArray(row.expected)||Object.keys(row.expected).some(id=>!ids.includes(id)))throw TypeError('Invalid benchmark case');
  seen.add(row.id);slices[row.language]++;
  const predicted=evaluateWorkJudgments(row.scores,{threshold});
  if(predicted.contradictions.length)contradictions++;
  if(row.expected.new_work===true){
   positiveWork++;
   if(predicted.answers.new_work.state==='unlikely'||predicted.answers.information_only.state==='likely')falseSuppression++
  }
  for(const id of ids){
   const c=counts[id],truth=Object.hasOwn(row.expected,id)?row.expected[id]:null,state=predicted.answers[id].state;
   if(truth===null){c.unknown++;continue}
   if(typeof truth!=='boolean')throw TypeError('Invalid reference label');
   c[truth?'positive':'negative']++;
   if(state==='likely')c[truth?'tp':'fp']++;
   else if(state==='unlikely')c[truth?'fn':'tn']++;
   else c[truth?'abstain_positive':'abstain_negative']++
  }
 }
 return {cases:cases.length,languages:slices,threshold,labels:Object.fromEntries(ids.map(id=>[id,summarize(counts[id])])),hypothetical_false_suppression:{count:falseSuppression,positive_work:positiveWork,rate:ratio(falseSuppression,positiveWork)},contradictory_cases:contradictions,mode:'offline_evaluation'};
}
