// Source group split and explicit partial reference labels. No manufactured scores.
import {WORK_CRITERIA} from './work-judgment.mjs';
const valid=new Set(WORK_CRITERIA.map(x=>x.id));
export function expandReferenceCorpus(corpus){
 if(!corpus||typeof corpus.version!=='string'||corpus.reference_kind!=='synthetic'||!Array.isArray(corpus.groups)||!corpus.groups.length||corpus.groups.length>1000)throw TypeError('Invalid synthetic reference corpus');
 const seen=new Set(),out={development:[],holdout:[]};
 for(const g of corpus.groups){
  if(typeof g.id!=='string'||!g.id||seen.has(g.id)||!Object.hasOwn(out,g.split)||!g.expected||Object.keys(g.expected).some(k=>!valid.has(k)||typeof g.expected[k]!=='boolean'))throw TypeError('Invalid reference group');seen.add(g.id);
  for(const language of ['ko','vi','en']){
   if(typeof g[language]!=='string'||!g[language].trim()||g[language].length>1500)throw TypeError('Invalid language reference');
   out[g.split].push({id:g.id+'-'+language,group_id:g.id,language,text:g[language],reference_revision:corpus.version,expected:{...g.expected}})
  }
 }
 return out
}
