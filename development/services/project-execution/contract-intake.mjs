import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {bad,fail,str,date} from './v4-common.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const maxBytes=2*1024*1024;
const pdfText=buffer=>new Promise((resolve,reject)=>{
 const exe=['/opt/homebrew/bin/pdftotext','/usr/bin/pdftotext','/usr/local/bin/pdftotext'].find(existsSync);
 if(!exe)return reject(fail(503,'PDF text extractor unavailable'));
 const child=spawn(exe,['-layout','-enc','UTF-8','-','-'],{stdio:['pipe','pipe','ignore'],env:{PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'}});
 let chunks=[],size=0,done=false;
 const finish=(err,val)=>{if(done)return;done=true;clearTimeout(timer);err?reject(err):resolve(val)};
 const stop=()=>{child.kill('SIGKILL');finish(fail(422,'PDF extraction exceeded bounds'))};
 const timer=setTimeout(stop,12000);
 child.on('error',()=>finish(fail(503,'PDF text extractor unavailable')));
 child.stdout.on('data',b=>{size+=b.length;if(size>180000)stop();else chunks.push(b)});
 child.on('close',code=>code===0?finish(null,Buffer.concat(chunks).toString('utf8')):finish(fail(422,'PDF text extraction failed')));
 child.stdin.on('error',()=>{});child.stdin.end(buffer)
});
export async function contractSource(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw bad();
 const name=str(raw.name,240);
 let bytes,text;
 if(raw.format==='text'){if(Object.keys(raw).sort().join(',')!=='format,name,text')throw bad();str(raw.text,26000);if(raw.text.length>26000)throw bad();text=raw.text;bytes=Buffer.from(text)}
 else if(raw.format==='pdf'){
  if(Object.keys(raw).sort().join(',')!=='base64,format,name')throw bad();
  if(typeof raw.base64!=='string'||raw.base64.length>Math.ceil(maxBytes/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.base64))throw bad();
  bytes=Buffer.from(raw.base64,'base64');if(!bytes.length||bytes.length>maxBytes||bytes.subarray(0,5).toString()!=='%PDF-')throw bad();text=await pdfText(bytes)
 }else throw bad();
 if(!text.trim())throw fail(422,'No extractable text; OCR not supported');
 return {name,sha256:sha(bytes),text}
}
const validDate=s=>{try{return date(s)}catch{return null}};
export function extractContract(source){
 const lines=source.text.split(/\r?\n/),candidates=[],seen=new Set();
 // Only explicit phase-labelled lines and pipe-delimited phase rows.
 // Never invent dates/fees; preserve original source line for review.
 for(let i=0;i<lines.length&&candidates.length<40;i++){
  const line=lines[i].trim();
  const m=/^(?:phase|stage|giai \u0111o\u1ea1n|\uc218\ud589\s*\ub2e8\uacc4|\ub2e8\uacc4)\s*(?:\d+[.)-]?\s*)?[:\-]\s*(.{1,300})$/iu.exec(line);
  if(!m)continue;
  const fields=m[1].split('|').map(x=>x.trim()),name=fields[0].slice(0,200);
  if(!name||seen.has(name.toLowerCase()))continue;seen.add(name.toLowerCase());
  const dates=(line.match(/\b\d{4}-\d{2}-\d{2}\b/g)??[]).map(validDate);
  const dated=dates.length===2&&dates.every(Boolean)&&dates[0]<=dates[1];
  // Only consume a complete fee column. A partial match turns "VND 1 000 000" into VND 1.
  const amount=fields.length>1?/^([A-Z]{3})\s+([0-9]{1,30})$/.exec(fields.at(-1)):null;
  candidates.push({name,start:dated?dates[0]:null,finish:dated?dates[1]:null,currency:amount?.[1]??null,amount_major:amount?.[2]??null,source_line:i+1,evidence:line.slice(0,300)})
 }
 return {source_name:source.name,source_sha256:source.sha256,candidates,method:'explicit_label_extraction_v1',requires_review:true,warning:'No OCR; unlabeled or ambiguous phases, fee types and rates require manual review.'}
}
// Explicitly labelled registration fields only. Conflicting values stay
// unresolved; no client identity, money, or inferred contractual obligation.
export function extractRegistration(source){
 const specs=[
  ['name',/^(?:project\s*(?:name|title)|프로젝트\s*명|사업명|tên\s*dự\s*án)\s*[:：]\s*(.+)$/iu,150],
  ['code',/^(?:project\s*(?:code|number)|프로젝트\s*(?:코드|번호)|사업\s*코드|mã\s*dự\s*án)\s*[:：]\s*(.+)$/iu,80],
  ['start_date',/^(?:project\s*start\s*date|commencement\s*date|착수일|ngày\s*khởi\s*công)\s*[:：]\s*(.+)$/iu,10]
 ];
 const found=new Map(specs.map(([k])=>[k,[]]));
 for(const [i,text] of source.text.split(/\r?\n/).entries()){
  const line=text.trim();
  for(const [field,re,max] of specs){const match=re.exec(line);if(!match)continue;const value=match[1].trim();if(!value||value.length>max||value.includes('\0')||field==='start_date'&&!validDate(value))continue;
   const entries=found.get(field);if(entries.length<2&&!entries.some(x=>x.value===value))entries.push({field,value,source_line:i+1,evidence:line.slice(0,250)})
  }
 }
 const candidates=[],ambiguous=[];
 for(const [field,values] of found){const unique=new Set(values.map(x=>x.value));if(unique.size===1)candidates.push(values[0]);else if(unique.size>1)ambiguous.push(field)}
 return {source_name:source.name,source_sha256:source.sha256,candidates,ambiguous,requires_review:true,method:'explicit_registration_labels_v1'}
}
