// Translation-only usage metering. Store numeric aggregates, not message text,
// identifiers, provider payloads, or organization-level billing credentials.
// Estimates use the public short-context Standard rate at collection time.
// https://developers.openai.com/api/docs/pricing (verified 2026-12-13).
export const TRANSLATION_RATE=Object.freeze({
 model:'gpt-6-luna',revision:'standard-short-2026-12-13',
 input_per_million_usd:'0.10',cached_input_per_million_usd:'0.01',output_per_million_usd:'0.50',
 input_nano_usd:100n,cached_nano_usd:10n,output_nano_usd:500n
});
const dayOf=d=>new Date(+d+7*3600000).toISOString().slice(0,10);
const token=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000;
export function translationUsage(response){
 const u=response?.usage;
 if(!token(u?.input_tokens)||!token(u?.output_tokens))return null;
 const cached=u.input_tokens_details?.cached_tokens;
 if(cached!==undefined&&(!token(cached)||cached>u.input_tokens))return null;
 const input=u.input_tokens,output=u.output_tokens,cachedInput=cached??0;
 const model=response?.model,tier=response?.service_tier;
 // Unknown models/tiers keep real token totals, but are not priced by guess.
 const modelKnown=model==null||model===TRANSLATION_RATE.model||/^gpt-6-luna-\d{4}-\d{2}-\d{2}$/.test(model);
 const standard=tier==null||['default','standard'].includes(tier);
 // A known non-default cache-write premium must not be silently underpriced.
 const details=u.input_tokens_details??{};
 const premium=Object.entries(details).some(([k,v])=>/cache.*writ/i.test(k)&&Number(v)>0);
 const estimated=modelKnown&&standard&&!premium?
  BigInt(input-cachedInput)*TRANSLATION_RATE.input_nano_usd+
  BigInt(cachedInput)*TRANSLATION_RATE.cached_nano_usd+
  BigInt(output)*TRANSLATION_RATE.output_nano_usd:null;
 return {input_tokens:input,cached_input_tokens:cachedInput,output_tokens:output,estimated_nano_usd:estimated};
}
const keys=['started','reported','priced','api_failures','input_tokens','cached_input_tokens','output_tokens','estimated_nano_usd'];
function totals(rows){
 const sum=Object.fromEntries(keys.map(k=>[k,0n]));
 for(const row of rows)for(const k of keys)sum[k]+=BigInt(row[k]);
 return {...Object.fromEntries(keys.map(k=>[k,sum[k].toString()])),unpriced_calls:(sum.started-sum.priced).toString()}
}
export function createTranslationUsageMeter(pool,{clock=()=>new Date(),onError=()=>console.warn('Translation usage recording unavailable; cost estimates may be incomplete')}={}){
 if(typeof pool?.query!=='function')throw TypeError('Translation usage requires a database');
 let enabled=false,errors=0,unrecorded=0;
 const rate=TRANSLATION_RATE;
 const query=(text,values)=>pool.query({text,values,query_timeout:2000});
 const unavailable=()=>({available:false,tracking_errors:errors,unrecorded_attempts:unrecorded});
 function reportError(){errors++;if(errors===1||errors%100===0)try{onError()}catch{}}
 const insert="INSERT INTO public.dice_translation_usage_daily(day,model,pricing_revision,started) VALUES($1,$2,$3,$4)";
 async function start(){
  try{
   if(!(await query("SELECT to_regclass('public.dice_translation_usage_daily') IS NOT NULL AS ready",[])).rows[0]?.ready)return false;
   await query(insert+' ON CONFLICT DO NOTHING',[dayOf(clock()),rate.model,rate.revision,0]);enabled=true;return true
  }catch{reportError();enabled=false;return false}
 }
 async function track(call){
  if(typeof call!=='function')throw TypeError('Translation provider call required');
  // Keep existing translation available if telemetry is unavailable. Do not
  // replay an ambiguous counter mutation or invent zero usage.
  const day=dayOf(clock()),id=[day,rate.model,rate.revision];
  let counted=false,response,failed=true;
  if(enabled)try{
   await query(insert+' ON CONFLICT(day,model,pricing_revision) DO UPDATE SET started=dice_translation_usage_daily.started+1,updated_at=now()',[...id,1]);counted=true
  }catch{unrecorded++;reportError()}
  else unrecorded++;
  try{response=await call();failed=response?.status!=='completed';return response}
  finally{
   if(counted){
    const u=translationUsage(response),estimated=u?.estimated_nano_usd??null;
    try{
     const result=await query('UPDATE public.dice_translation_usage_daily SET reported=reported+$4,priced=priced+$5,api_failures=api_failures+$6,input_tokens=input_tokens+$7,cached_input_tokens=cached_input_tokens+$8,output_tokens=output_tokens+$9,estimated_nano_usd=estimated_nano_usd+$10,updated_at=now() WHERE day=$1 AND model=$2 AND pricing_revision=$3',[...id,Number(!!u),Number(estimated!==null),Number(failed),u?.input_tokens??0,u?.cached_input_tokens??0,u?.output_tokens??0,estimated?.toString()??'0']);
     if(result.rowCount!==1)reportError()
    }catch{reportError()}
   }
  }
 }
 async function status(c=pool){
  const today=dayOf(clock()),month=today.slice(0,7)+'-01';
  try{
   if(!(await c.query("SELECT to_regclass('public.dice_translation_usage_daily') IS NOT NULL AS ready")).rows[0]?.ready)return unavailable();
   const since=(await c.query('SELECT min(created_at) AS since FROM public.dice_translation_usage_daily')).rows[0]?.since;
   const {rows}=await c.query("SELECT day::text AS day,model,pricing_revision,started::text,reported::text,priced::text,api_failures::text,input_tokens::text,cached_input_tokens::text,output_tokens::text,estimated_nano_usd::text FROM public.dice_translation_usage_daily WHERE day BETWEEN $1::date-30 AND $1::date ORDER BY day DESC,model,pricing_revision",[today]);
   const days=[...new Set(rows.map(x=>x.day))];
   return {available:true,tracking_active:enabled,tracked_since:since?new Date(since).toISOString():null,timezone:'Asia/Ho_Chi_Minh',today,month_start:month,
    tracking_errors:errors,unrecorded_attempts:unrecorded,
    rates:{model:rate.model,revision:rate.revision,input_per_million_usd:rate.input_per_million_usd,cached_input_per_million_usd:rate.cached_input_per_million_usd,output_per_million_usd:rate.output_per_million_usd},
    daily:totals(rows.filter(x=>x.day===today)),monthly:totals(rows.filter(x=>x.day>=month)),
    days:days.map(day=>({day,...totals(rows.filter(x=>x.day===day))}))}
  }catch{reportError();return unavailable()}
 }
 return Object.freeze({start,track,status})
}
