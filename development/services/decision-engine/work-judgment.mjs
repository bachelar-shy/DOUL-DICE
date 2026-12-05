// Provider-independent, offline DOUL advisory evaluation contract.
// It consumes already supplied judgment scores; it does not perform inference,
// communicate with any provider, persist data or change operational state.
export const RULESET_VERSION='doul.work.v0.1';
const entries=[
 ['new_work','An outstanding new obligation to perform or track','Completed delivery, greeting, or change to an existing task alone'],
 ['own_action','Current user must perform outstanding work, including technical review','Tracking someone else delivering is not their own execution'],
 ['followup','Current user must track another party delivering or replying','A request does not prove an accepted commitment'],
 ['multiple_obligations','More than one independently trackable outstanding obligation','A single task with descriptive conditions'],
 ['existing_task_change','Explicit change or completion intent for an existing task','Similar wording alone does not identify the same task'],
 ['explicit_urgency','Express urgency or blocking impact','A short deadline alone does not prove urgency'],
 ['missing_information','Unclear essential scope, actor, date or intent','Do not invent authority or a deadline'],
 ['information_only','Information or acknowledgment without outstanding work','A note containing information plus a new obligation']
];
export const WORK_CRITERIA=Object.freeze(entries.map(([id,criterion,counterexample])=>Object.freeze({id,criterion,counterexample})));
const ids=WORK_CRITERIA.map(x=>x.id);
const known=new Set(ids);
export function evaluateWorkJudgments(scores,{threshold=0.85}={}){
 if(!scores||typeof scores!=='object'||Array.isArray(scores)||!Number.isFinite(threshold)||threshold<=0.5||threshold>1)throw new TypeError('Invalid work judgment input');
 if(Object.keys(scores).some(id=>!known.has(id)))throw new TypeError('Unknown work judgment ID');
 const answers=Object.fromEntries(ids.map(id=>{
  const value=Object.hasOwn(scores,id)?scores[id]:null;
  if(value===null)return [id,{state:'unavailable',score:null}];
  if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>1)throw new TypeError('Invalid judgment score');
  return [id,{state:value>=threshold?'likely':value<=1-threshold?'unlikely':'uncertain',score:value}]
 }));
 const likely=id=>answers[id].state==='likely';
 const contradictions=[];
 if(likely('information_only')&&['new_work','own_action','followup','existing_task_change','multiple_obligations'].some(likely))contradictions.push('information_with_obligation');
 if(likely('multiple_obligations')&&answers.new_work.state==='unlikely'&&answers.existing_task_change.state==='unlikely')contradictions.push('multiple_without_work_or_change');
 const reviewReasons=[...contradictions];
 if(likely('missing_information'))reviewReasons.push('missing_information');
 if(likely('existing_task_change'))reviewReasons.push('existing_task_identity_unconfirmed');
 if(ids.some(id=>answers[id].state==='unavailable'||answers[id].state==='uncertain'))reviewReasons.push('incomplete_or_uncertain_judgment');
 return {ruleset:RULESET_VERSION,mode:'offline_advisory',threshold,answers,contradictions,review_reasons:reviewReasons,requires_review:true,may_mutate:false,may_suppress_drafts:false};
}
