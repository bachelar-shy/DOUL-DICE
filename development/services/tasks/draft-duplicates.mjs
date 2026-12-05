// Local advisory comparison only. No task content is sent to the AI provider.
const normalize=v=>String(v).normalize('NFKC').toLocaleLowerCase('en').replace(/[\p{P}\p{Z}\s]+/gu,' ').trim();
export function duplicateDraftHints(drafts,own){
 if(!Array.isArray(drafts)||!Array.isArray(own))throw TypeError('Invalid duplicate input');
 return drafts.map(d=>{
  const title=normalize(d.title);
  const possible=own.filter(r=>r.category===d.category&&r.task_type===d.task_type&&title&&normalize(r.title)===title).slice(0,5).map(r=>({id:r.id,due:r.due}));
  return {...d,possible_duplicates:possible,requires_confirmation:true}
 })
}
