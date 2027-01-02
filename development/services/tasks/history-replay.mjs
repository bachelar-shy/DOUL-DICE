// Read-only replay of Level 1 operational history. No retroactive facts are
// invented for pre-v1 events, truncated timelines, gaps or inconsistent values.
export function replayTaskHistory(events){
 if(!Array.isArray(events)||events.length>10000)throw TypeError('Invalid history');
 const rows=[...events].sort((a,b)=>Number(a.revision)-Number(b.revision));
 let state=null,assignment=null,revision=0;const issues=[];
 function merge(current,patch,initial,at,kind){
  if(initial){if(current!==null)issues.push({revision:at,reason:kind+'_duplicate_initial'});return {...initial}}
  if(!patch)return current;
  if(!current){issues.push({revision:at,reason:kind+'_missing_initial'});return null}
  const next={...current};for(const [key,value] of Object.entries(patch)){
   if(!value||!Object.hasOwn(value,'before')||!Object.hasOwn(value,'after')||!Object.hasOwn(next,key)||JSON.stringify(next[key])!==JSON.stringify(value.before)){issues.push({revision:at,reason:kind+'_before_mismatch',field:key});continue}
   next[key]=value.after
  }return next
 }
 for(const row of rows){
  const r=Number(row.revision),d=row.details;
  if(!Number.isSafeInteger(r)||r<1||r!==revision+1)issues.push({revision:r,reason:'revision_gap_or_duplicate'});
  revision=r;
  if(d?.history_version!==1){issues.push({revision:r,reason:'legacy_or_unknown_history'});continue}
  const initial=d.initial&&Object.hasOwn(d.initial,'title')&&!Object.hasOwn(d.initial,'description')?{...d.initial,description:''}:d.initial;
  state=merge(state,d.changes,initial,r,'task');
  if(d.assignment)assignment=merge(assignment,d.assignment.changes,d.assignment.initial,r,'assignment');
 }
 if(!state)issues.push({revision,reason:'no_initial_state'});
 return {complete:issues.length===0,revision,state:issues.length?null:state,assignment:issues.length?null:assignment,issues}
}
