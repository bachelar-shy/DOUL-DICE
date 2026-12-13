// Derived result storage only. Never persist drafts, raw source text, tokens or actor names.
const fail=(status,message)=>Object.assign(Error(message),{status});
export function createPostgresTranslationCache({tx,readCurrent}){
 const args=x=>[x.room,x.id,x.target,x.revision,x.digest,x.namespace];
 async function check(c,x){
  const m=await readCurrent(c,x.room,x.user,x.id);
  if(m.revision!==x.revision||m.membership_epoch!==x.epoch||m.text!==x.text)throw fail(409,'Message changed; retry');
 }
 return {
  async get(x){return tx(async c=>{
   await check(c,x);
   const {rows:[r]}=await c.query('SELECT source_lang,unchanged,translated_text FROM public.dice_message_translation_cache WHERE room_id=$1 AND message_id=$2 AND target_lang=$3 AND revision=$4 AND source_digest=$5 AND provider_namespace=$6 AND expires_at>now()',args(x));
   return r?{source:r.source_lang,target:x.target,unchanged:r.unchanged,text:r.unchanged?x.text:r.translated_text}:null
  })},
  async set(x,out){return tx(async c=>{
   // readCurrent holds the room SHARE lock until commit. Existing edits/recalls
   // acquire its UPDATE lock and purge the old derived text in that transaction.
   await check(c,x);
   await c.query("INSERT INTO public.dice_message_translation_cache(room_id,message_id,target_lang,revision,source_digest,provider_namespace,source_lang,unchanged,translated_text,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()+interval '30 days') ON CONFLICT(room_id,message_id,target_lang) DO UPDATE SET revision=EXCLUDED.revision,source_digest=EXCLUDED.source_digest,provider_namespace=EXCLUDED.provider_namespace,source_lang=EXCLUDED.source_lang,unchanged=EXCLUDED.unchanged,translated_text=EXCLUDED.translated_text,expires_at=EXCLUDED.expires_at",[...args(x),out.source,out.unchanged,out.unchanged?null:out.text]);
   await c.query('DELETE FROM public.dice_message_translation_cache WHERE (room_id,message_id,target_lang) IN (SELECT room_id,message_id,target_lang FROM public.dice_message_translation_cache WHERE expires_at<=now() ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED)');
  })}
 }
}
