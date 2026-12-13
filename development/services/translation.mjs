// Authenticated translation; API results may be shared only by exact message version.
import {createHash} from 'node:crypto';
import {makeSegmentedTranslationProvider,accurateLocalGenerate,accurateLocalBatch} from './segmented-translation.mjs';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const languages={ko:'Korean',vi:'Vietnamese',en:'English'};
const digest=text=>createHash('sha256').update(text).digest('hex');
export function localTranslationProvider(){return makeSegmentedTranslationProvider({generate:accurateLocalGenerate,generateBatch:accurateLocalBatch})}
export function createTranslation({provider=null,rooms,social,state,readMessage=null,persistentCache=null}){
 const shared=provider?.providerName==='openai'&&typeof provider.cacheNamespace==='string';
 const maxParallel=shared?4:1;
 let busy=0;
 const cache=new Map(),pending=new Map(),limits=new Map(),metrics={requests:0,cache_hits:0,persistent_hits:0,coalesced:0,failures:0,source_characters:0,cache_errors:0};
 const ready=()=>({enabled:!!provider,languages:Object.keys(languages),provider:provider?(provider.providerName==='openai'?'openai':'local'):'disabled',...metrics});
 function input(data){if(!Object.hasOwn(languages,data.target))throw fail(400,'Invalid translation language');return data.target}
 function allow(user){const now=Date.now();for(const [id,times] of limits)if(!times.some(t=>now-t<60000))limits.delete(id);let hits=(limits.get(user)||[]).filter(t=>now-t<60000);if(hits.length>=12)throw fail(429,'Translation rate limit');hits.push(now);limits.set(user,hits)}
 function valid(result){return result&&typeof result.text==='string'&&result.text.trim()&&result.text.length<=6000&&['ko','vi','en','unknown'].includes(result.source)}
 function remember(key,out){if(!key||(!shared&&out.unchanged))return;cache.delete(key);cache.set(key,{out,until:Date.now()+30*60*1000});while(cache.size>200)cache.delete(cache.keys().next().value)}
 async function run(user,text,target,key,verify,retry=false,context=null,cacheOnly=false){
  if(!provider)throw fail(503,'Translation unavailable');
  if(typeof text!=='string'||!text.trim()||text.length>2000)throw fail(400,'Translation supports up to 2000 characters');
  if(key&&!retry){
   const hit=cache.get(key);
   if(hit&&hit.until>Date.now()){await verify();metrics.cache_hits++;return {...hit.out}}
   if(hit)cache.delete(key);
   if(shared&&context&&persistentCache){
    let result=null;
    try{result=await persistentCache.get(context)}catch(e){if([403,404,409].includes(e?.status))throw e;metrics.cache_errors++;if(cacheOnly)throw fail(503,'Translation cache unavailable')}
    if(valid(result)&&result.target===target){await verify();metrics.cache_hits++;metrics.persistent_hits++;remember(key,result);return {...result}}
   }
  }
  // Restore is read-only with respect to the provider, even on a cache miss.
  if(cacheOnly){await verify();return {cached:false}}
  // All callers have already passed their own access checks. A joining request
  // never inherits the first caller's membership, token or post-call authority.
  if(shared&&key&&pending.has(key)){allow(user);const out=await pending.get(key);await verify();metrics.coalesced++;return {...out}}
  allow(user);
  if(busy>=maxParallel)throw fail(429,'Translation busy; retry shortly');
  busy++;metrics.requests++;metrics.source_characters+=text.length;
  const generate=async()=>{
   let result;try{result=await provider(text,target)}catch(e){metrics.failures++;throw fail(503,e.translationValidation?e.message:'Translation unavailable')}
   if(!valid(result)){metrics.failures++;throw fail(503,'Translation unavailable')}
   return {text:result.text,source:result.source,target,unchanged:result.text.trim()===text.trim()}
  };
  // Pending contains only the provider computation, not a caller's authorization.
  // A revoked initiating member does not invalidate an independently authorized joiner.
  const work=generate();
  if(shared&&key)pending.set(key,work);
  try{
   const out=await work;
   await verify();
   if(shared&&context&&persistentCache){
    try{await persistentCache.set(context,out)}catch(e){if([403,404,409].includes(e?.status))throw e;metrics.cache_errors++}
   }
   remember(key,out);
   return {...out}
  }finally{if(shared&&key&&pending.get(key)===work)pending.delete(key);busy--}
 }
 async function message(room,user,id,data,auth){
  if(readMessage){
   const target=input(data),m=await readMessage(room,user,id);
   const verify=async()=>{await auth();const n=await readMessage(room,user,id);if(n.revision!==m.revision||n.membership_epoch!==m.membership_epoch||n.text!==m.text)throw fail(409,'Message changed; retry')};
   const context=shared?{room,user,id,text:m.text,revision:m.revision,epoch:m.membership_epoch,target,namespace:provider.cacheNamespace,digest:digest(m.text)}:null;
   const key=context?JSON.stringify([room,id,m.revision,context.digest,target,context.namespace]):JSON.stringify([user,room,id,m.membership_epoch,m.revision,target]);
   return run(user,m.text,target,key,verify,data.retry===true&&data.cache_only!==true,context,data.cache_only===true)
  }
  const target=input(data);social.active(room,user,id);const m=state.get(id);
  const verify=async()=>{await auth();social.active(room,user,id);if(state.get(id).revision!==m.revision)throw fail(409,'Message changed; retry')};
  const key=shared?JSON.stringify([room,id,m.revision,digest(m.text),target,provider.cacheNamespace]):JSON.stringify([user,room,id,m.revision,target]);
  return run(user,m.text,target,key,verify,data.retry===true&&data.cache_only!==true,null,data.cache_only===true)
 }
 function draft(user,data,auth){return run(user,data.text,input(data),null,auth)}
 return {ready,message,draft}
}
