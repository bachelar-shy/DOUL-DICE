// Local-only, explicitly enabled model adapter. Never sends content to an external provider.
const fail=(status,message)=>Object.assign(new Error(message),{status});
const languages={ko:'Korean',vi:'Vietnamese',en:'English'};
import {makeSegmentedTranslationProvider,accurateLocalGenerate,accurateLocalBatch} from './segmented-translation.mjs';
export function localTranslationProvider(){return makeSegmentedTranslationProvider({generate:accurateLocalGenerate,generateBatch:accurateLocalBatch})}
export function createTranslation({provider=null,rooms,social,state,readMessage=null}){
 let busy=false;
 const cache=new Map(),limits=new Map(),metrics={requests:0,cache_hits:0,failures:0,source_characters:0};
 const ready=()=>({enabled:!!provider,languages:Object.keys(languages),provider:provider?'local':'disabled',...metrics});
 function input(data){if(!Object.hasOwn(languages,data.target))throw fail(400,'Invalid translation language');return data.target}
 function allow(user){const now=Date.now();for(const [id,times] of limits)if(!times.some(t=>now-t<60000))limits.delete(id);let hits=(limits.get(user)||[]).filter(t=>now-t<60000);if(hits.length>=12)throw fail(429,'Translation rate limit');hits.push(now);limits.set(user,hits)}
 async function run(user,text,target,key,verify,retry=false){
  if(!provider)throw fail(503,'Translation unavailable');
  if(typeof text!=='string'||!text.trim()||text.length>2000)throw fail(400,'Translation supports up to 2000 characters');
  if(key&&!retry&&cache.has(key)){await verify();metrics.cache_hits++;return cache.get(key)}
  allow(user);
  if(busy)throw fail(429,'Translation busy; retry shortly');
  busy=true;metrics.requests++;metrics.source_characters+=text.length;
  try{
   let result;try{result=await provider(text,target)}catch(e){metrics.failures++;throw fail(503,e.translationValidation?e.message:'Translation unavailable')}
   await verify();
   if(!result||typeof result.text!=='string'||!result.text.trim()||result.text.length>6000||!['ko','vi','en','unknown'].includes(result.source)){metrics.failures++;throw fail(503,'Translation unavailable')}
   const source=result.source;
   const out={text:result.text,source,target,unchanged:result.text.trim()===text.trim()};
   if(key&&!out.unchanged){cache.set(key,out);while(cache.size>200)cache.delete(cache.keys().next().value)}
   return out
  }finally{busy=false}
 }
 async function message(room,user,id,data,auth){
  if(readMessage){
   const target=input(data),m=await readMessage(room,user,id);
   const verify=async()=>{await auth();const n=await readMessage(room,user,id);if(n.revision!==m.revision||n.membership_epoch!==m.membership_epoch||n.text!==m.text)throw fail(409,'Message changed; retry')};
   return run(user,m.text,target,JSON.stringify([user,room,id,m.membership_epoch,m.revision,target]),verify,data.retry===true)
  }
  const target=input(data);social.active(room,user,id);const m=state.get(id);
  
  const verify=()=>{auth();social.active(room,user,id);if(state.get(id).revision!==m.revision)throw fail(409,'Message changed; retry')};
  return run(user,m.text,target,JSON.stringify([user,room,id,m.revision,target]),verify,data.retry===true)
 }
 function draft(user,data,auth){return run(user,data.text,input(data),null,auth)}
 return {ready,message,draft}
}
