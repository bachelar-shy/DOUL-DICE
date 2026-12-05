// Authenticated per-user invalidation long poll, not a private protocol clone.
// Durable history stays in the existing event journal; this signal carries no message data.
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function createUpdates(db){
 const epoch=randomUUID(),versions=new Map(),waiting=new Map(),all=new Set();
 let closed=false;
 const current=user=>({epoch,revision:versions.get(user)||0});
 function users(ids){
  for(const user of new Set(ids)){versions.set(user,(versions.get(user)||0)+1);for(const wake of [...(waiting.get(user)||[])])wake()}
 }
 function rooms(ids){const members=new Set();for(const id of new Set(ids))for(const x of db.prepare('SELECT user_id FROM members WHERE room_id=?').all(id))members.add(x.user_id);users(members)}
 function wait(user,params,res){
  const raw=params.get('after');const prior=params.get('epoch');
  if(raw!==null&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))))throw fail(400,'Invalid update cursor');
  if(closed||prior!==epoch||raw===null||Number(raw)!==current(user).revision)return Promise.resolve(current(user));
  if(all.size>=256||(waiting.get(user)?.size||0)>=32)throw fail(429,'Too many update connections');
  return new Promise(resolve=>{
   let timer;const set=waiting.get(user)||new Set();waiting.set(user,set);
   const finish=()=>{clearTimeout(timer);set.delete(finish);all.delete(finish);if(!set.size)waiting.delete(user);res.off('close',finish);resolve(current(user))};
   set.add(finish);all.add(finish);res.once('close',finish);timer=setTimeout(finish,10000)
  })
 }
 function close(){closed=true;for(const wake of [...all])wake()}
 return {wait,users,rooms,close};
}
