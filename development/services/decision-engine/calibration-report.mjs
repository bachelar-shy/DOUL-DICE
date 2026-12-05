// Offline evaluation protocol. No inference, no learned calibration, no auto-promotion.
import {evaluateBenchmark} from './benchmark.mjs';
import {WORK_CRITERIA} from './work-judgment.mjs';
const labels=WORK_CRITERIA.map(x=>x.id),languages=['ko','vi','en'],thresholds=[.8,.85,.9,.95];
function finiteRatio(a,b){return b?a/b:null}
function quality(cases){
 const out={};
 for(const id of labels){
  let count=0,missing=0,squared=0;
  const bins=Array.from({length:10},(_,i)=>({from:i/10,to:(i+1)/10,count:0,sum:0,positive:0}));
  for(const c of cases){
   const y=c.expected[id];if(typeof y!=='boolean')continue;
   const p=c.scores[id];if(p==null){missing++;continue}
   count++;squared+=(p-Number(y))**2;
   const bin=bins[Math.min(9,Math.floor(p*10))];bin.count++;bin.sum+=p;bin.positive+=Number(y)
  }
  const reliability=bins.map(b=>({from:b.from,to:b.to,count:b.count,mean_score:finiteRatio(b.sum,b.count),observed_positive_rate:finiteRatio(b.positive,b.count)}));
  const error=bins.reduce((sum,b)=>sum+(b.count?Math.abs(b.sum-b.positive):0),0);
  out[id]={scored:count,missing_score:missing,brier:finiteRatio(squared,count),ece_10:finiteRatio(error,count),reliability}
 }
 return out
}
function validateCorpus(cases){
 if(!Array.isArray(cases)||!cases.length||cases.length>10000)throw TypeError('Invalid corpus');
 // Benchmark validates labels, identities, scores and language.
 evaluateBenchmark(cases);
 const groups=new Set();
 for(const x of cases){
  if(typeof x.group_id!=='string'||!x.group_id.trim()||x.group_id.length>200||typeof x.reference_revision!=='string'||!x.reference_revision.trim()||x.reference_revision.length>100)throw TypeError('Source group and adjudication revision required');
  groups.add(x.group_id)
 }
 return groups
}
function score(cases,threshold){
 return {overall:evaluateBenchmark(cases,{threshold}),by_language:Object.fromEntries(languages.map(l=>{const rows=cases.filter(c=>c.language===l);return [l,rows.length?evaluateBenchmark(rows,{threshold}):null]})),calibration:quality(cases),calibration_by_language:Object.fromEntries(languages.map(l=>[l,quality(cases.filter(c=>c.language===l))]))}
}
function gate(result,{minPerClass,minPrecision,minRecall,maxFalseSuppression}){
 const reasons=[];
 for(const lang of languages){
  const r=result.by_language[lang];
  if(!r){reasons.push(lang+':missing_slice');continue}
  // New work and existing-task changes are distinct critical judgments.
  for(const id of ['new_work','existing_task_change']){
   const l=r.labels[id];
   if(l.positive<minPerClass||l.negative<minPerClass)reasons.push(lang+':'+id+':insufficient_reference_support');
   else{
    if(l.precision===null||l.precision<minPrecision)reasons.push(lang+':'+id+':precision');
    if(l.recall===null||l.recall<minRecall)reasons.push(lang+':'+id+':recall')
   }
  }
  const f=r.hypothetical_false_suppression;
  if(f.rate===null||f.rate>maxFalseSuppression)reasons.push(lang+':false_suppression');
 }
 return {passes:reasons.length===0,reasons}
}
export function evaluateHeldoutCalibration({development,holdout,provenance,policy={}}={}){
 if(!provenance||typeof provenance.model_version!=='string'||!provenance.model_version.trim()||provenance.model_version.length>100||typeof provenance.dataset_version!=='string'||!provenance.dataset_version.trim()||provenance.dataset_version.length>100||!['synthetic','adjudicated'].includes(provenance.reference_kind))throw TypeError('Versioned provenance required');
 const devGroups=validateCorpus(development),testGroups=validateCorpus(holdout),ids=new Set(development.map(x=>x.id));
 if(holdout.some(x=>ids.has(x.id))||[...testGroups].some(g=>devGroups.has(g)))throw TypeError('Development and holdout source groups overlap');
 const p={minPerClass:policy.minPerClass??30,minPrecision:policy.minPrecision??.90,minRecall:policy.minRecall??.90,maxFalseSuppression:policy.maxFalseSuppression??.01};
 if(!Number.isSafeInteger(p.minPerClass)||p.minPerClass<1||p.minPerClass>1000||[p.minPrecision,p.minRecall,p.maxFalseSuppression].some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0||x>1))throw TypeError('Invalid evaluation policy');
 const sweep=thresholds.map(threshold=>{const metrics=score(development,threshold);return {threshold,gate:gate(metrics,p),coverage:metrics.overall.labels.new_work.coverage,metrics}});
 const chosen=sweep.filter(x=>x.gate.passes).sort((a,b)=>(b.coverage??0)-(a.coverage??0)||b.threshold-a.threshold)[0]??null;
 // Only the frozen development choice is evaluated against holdout. No test-set tuning.
 const holdoutResult=chosen?score(holdout,chosen.threshold):null;
 const holdoutGate=holdoutResult?gate(holdoutResult,p):null;
 return {protocol:'doul.work.heldout.v1',provenance:{model_version:provenance.model_version,dataset_version:provenance.dataset_version,reference_kind:provenance.reference_kind},policy:p,development:{cases:development.length,source_groups:devGroups.size,thresholds:sweep},selected_threshold:chosen?.threshold??null,holdout:{cases:holdout.length,source_groups:testGroups.size,metrics:holdoutResult,gate:holdoutGate},status:!chosen?'development_gate_failed':!holdoutGate.passes?'holdout_gate_failed':provenance.reference_kind==='synthetic'?'synthetic_protocol_passed':'eligible_for_human_review',automatic_promotion:false,may_suppress_drafts:false}
}
