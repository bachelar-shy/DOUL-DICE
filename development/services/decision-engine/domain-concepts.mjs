// Small DOUL engineering concept dictionary. Cross-language retrieval, not
// model embeddings, task identity or calibrated semantic similarity.
export const CONCEPT_VERSION='doul.engineering.concepts.v1';
const entries=[
 ['steel',['철골','강구조','steel structure','structural steel','kết cấu thép']],
 ['calculation',['계산서','구조계산','calculation','calculations','bản tính','tính toán']],
 ['waterproofing',['방수','waterproofing','chống thấm']],
 ['drawing',['도면','drawing','drawings','bản vẽ']],
 ['electrical_capacity',['전력용량','전력 용량','electrical capacity','power capacity','công suất điện']],
 ['fire_protection',['소방','fire protection','chữa cháy','pccc']],
 ['schedule',['공정표','공정 계획','schedule','construction programme','tiến độ']],
 ['quantity',['물량','quantity','quantities','khối lượng']],
 ['approval',['승인','approval','phê duyệt']],
 ['permit',['인허가','permitting','permit','thủ tục pháp lý']],
 ['equipment',['장비','equipment','thiết bị']],
 ['layout',['배치도','layout','bố trí']],
 ['variation',['설계변경','설계 변경','design change','variation','thay đổi thiết kế']],
 ['test_certificate',['시험성적서','test certificate','chứng chỉ thử nghiệm']],
 ['single_line',['단선결선도','단선 결선도','single-line diagram','sơ đồ điện một sợi']]
];
const normal=v=>String(v).normalize('NFKC').toLowerCase().replace(/\s+/gu,' ');
export function concepts(text){const s=normal(text),out=new Set();for(const [id,words] of entries){if(words.some(w=>s.includes(normal(w))))out.add(id)}return out}
export function rankDomainConcepts(text,tasks,{limit=10}={}){
 if(typeof text!=='string'||text.length>20000||!Array.isArray(tasks)||tasks.length>500||!Number.isSafeInteger(limit)||limit<1||limit>20)throw TypeError('Invalid concept retrieval');
 const source=concepts(text),out=[];
 for(const t of tasks){const title=concepts(t.title),overlap=[...title].filter(x=>source.has(x));if(overlap.length<2||overlap.length/title.size<.5)continue;out.push({task_id:t.task_id,revision:t.revision,matched_concept_count:overlap.length,concept_coverage:Math.round(overlap.length/title.size*100),concept_ruleset:CONCEPT_VERSION,identity_confirmed:false})}
 return out.sort((a,b)=>b.concept_coverage-a.concept_coverage||b.matched_concept_count-a.matched_concept_count||a.task_id.localeCompare(b.task_id)).slice(0,limit)
}
