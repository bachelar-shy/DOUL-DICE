// Independent local rules. No inference provider, source retrieval, or operational writes.
export const PROJECT_RULESET='doul.project.v1.0';
export const PROJECT_MODEL='local-exact-evidence.v1';
const normalize=v=>String(v).normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const escaped=v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const weights={code:96,name:94,alias:86,client:50,person:25};
function terms(c){
 const out=[];for(const kind of ['code','name','alias','client','person']){
  const values=kind==='code'||kind==='name'?[c[kind]]:c[kind+'es']??(kind==='alias'?c.aliases:kind==='client'?c.clients:c.people)??[];
  if(!Array.isArray(values)||values.length>50)throw TypeError('Invalid project evidence metadata');
  for(const [index,value] of values.entries()){
   if(typeof value!=='string'||value.length>200)throw TypeError('Invalid project evidence term');
   const word=normalize(value);if(word.length<2||kind==='code'&&word.length<3||kind==='alias'&&word.length<3)continue;
   out.push({kind,index,word})
  }
 }
 return out
}
function hits(text,term){
 // Latin/code boundary permits a following Korean particle; Latin substrings
 // (e.g. ABC in ABCD) are rejected. Non-Latin names use Unicode boundaries.
 const latin=/^[\p{Script=Latin}\p{N}_-]/u.test(term.word)&&/[\p{Script=Latin}\p{N}_-]$/u.test(term.word);
 const adjacent=latin?'[\\p{Script=Latin}\\p{N}_-]':'[\\p{L}\\p{N}_]';
 const rx=new RegExp('(?<!'+adjacent+')'+escaped(term.word)+'(?!'+adjacent+')','gu');
 return [...text.matchAll(rx)].slice(0,3).map(m=>({kind:term.kind,term_index:term.index,start:m.index,end:m.index+m[0].length}))
}
export function classifyProjectEvidence({text,candidates}){
 if(typeof text!=='string'||text.length>20000||!Array.isArray(candidates)||candidates.length>200)throw TypeError('Invalid project identification input');
 const normalized=normalize(text),seen=new Set(),matched=[];
 for(const c of candidates){
  if(!c||typeof c.id!=='string'||!uuid.test(c.id)||seen.has(c.id)||!Number.isSafeInteger(c.revision)||c.revision<1)throw TypeError('Invalid authorized candidate');
  seen.add(c.id);
  const evidence=terms(c).flatMap(t=>hits(normalized,t));
  if(!evidence.length)continue;
  const kinds=new Set(evidence.map(e=>e.kind));
  let score=Math.max(...evidence.map(e=>weights[e.kind]));
  if(kinds.has('client')&&kinds.has('person'))score=Math.max(score,70);
  // Heuristic rank only. No probability claim or automatic assignment.
  matched.push({project_id:c.id,project_revision:c.revision,score,evidence,metadata_revision:c.metadata_revision??null})
 }
 return summarizeProjectEvidence(matched)
}
export function summarizeProjectEvidence(matched){
 const collisions=new Set();
 for(let i=0;i<matched.length;i++)for(let j=i+1;j<matched.length;j++)
  if(matched[i].evidence.some(a=>matched[j].evidence.some(b=>a.start===b.start&&a.end===b.end&&['code','name','alias'].includes(a.kind)&&['code','name','alias'].includes(b.kind)))){collisions.add(matched[i].project_id);collisions.add(matched[j].project_id)}
 const ordered=matched.sort((a,b)=>b.score-a.score||a.project_id.localeCompare(b.project_id));
 return {ruleset:PROJECT_RULESET,model_version:PROJECT_MODEL,score_type:'uncalibrated_evidence_rank',candidates:ordered,assessment:collisions.size?'ambiguous':ordered.filter(x=>x.score>=86).length>1?'multiple_candidates':ordered.length===0?'unassigned':ordered[0].score>=86?'candidate':'weak_evidence',requires_review:true,may_mutate:false}
}
