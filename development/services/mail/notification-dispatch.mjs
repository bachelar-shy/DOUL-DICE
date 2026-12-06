// Bounded worker tick, invoked only by an approved host. Not a timer or a new bot.
import {withPgTransaction} from '../postgres-workspace.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
export function notificationRetryDelay(attempt){
 if(!Number.isInteger(attempt)||attempt<1||attempt>8)throw TypeError('Invalid retry attempt');
 return Math.min(3600,15*2**(attempt-1))
}
export function createNotificationDispatcher(pool,{publishNotification,authorize}={}){
 if(typeof publishNotification!=='function'||typeof authorize!=='function')throw TypeError('Approved worker adapters required');
 return Object.freeze({
  async tick({limit=20}={}){
   if(!Number.isInteger(limit)||limit<1||limit>50)throw TypeError('Invalid bounded tick');
   if(await authorize()!==true)throw Object.assign(Error('Notification dispatch unavailable'),{status:403});
   // One session-level advisory lock for this dispatcher. Do not hold a DB
   // transaction over the call to the native transactional publisher.
   const c=await pool.connect();let locked=false,broken=false;
   try{
    locked=(await one(c,"SELECT pg_try_advisory_lock(hashtextextended('dice.mail.notification.dispatch.v1',0)) AS locked")).locked;
    if(!locked)return {busy:true,processed:0,posted:0,retried:0,blocked:0,cancelled:0};
    const {rows}=await c.query(`SELECT n.id FROM dice_mail.bot_notifications n LEFT JOIN dice_mail.notification_retries r ON r.notification_id=n.id
     WHERE n.state='pending' AND (r.notification_id IS NULL OR r.last_outcome='retry' AND r.next_attempt_at<=now()) ORDER BY n.created_at,n.id LIMIT $1`,[limit]);
    const out={busy:false,processed:0,posted:0,retried:0,blocked:0,cancelled:0};
    for(const x of rows){
     let state;
     try{const v=await publishNotification(x.id);if(!['posted','cancelled'].includes(v?.state))throw Error('Invalid publisher result');state=v.state}
     catch(e){
      // No provider error strings, subjects, recipients or body content in retry metadata.
      state=[400,403,404,422].includes(e?.status)?'blocked':'retry'
     }
     const saved=await withPgTransaction(pool,async db=>{
      const current=await one(db,'SELECT state FROM dice_mail.bot_notifications WHERE id=$1',[x.id]);
      if(!current)return 'blocked';
      if(current.state==='posted'||current.state==='cancelled')return current.state;
      const previous=await one(db,'SELECT attempts FROM dice_mail.notification_retries WHERE notification_id=$1',[x.id]);
      const attempts=Math.min(8,Number(previous?.attempts??0)+1),next=state==='blocked'||attempts===8?'blocked':'retry';
      await db.query('INSERT INTO dice_mail.notification_retries(notification_id,attempts,next_attempt_at,last_outcome) VALUES($1,$2,now()+make_interval(secs=>$3),$4) ON CONFLICT(notification_id) DO UPDATE SET attempts=EXCLUDED.attempts,next_attempt_at=EXCLUDED.next_attempt_at,last_outcome=EXCLUDED.last_outcome,updated_at=now()',[x.id,attempts,notificationRetryDelay(attempts),next]);return next
     },{isolation:'SERIALIZABLE'});
     out.processed++;out[saved==='retry'?'retried':saved]++;
    }
    return out
   }finally{if(locked){try{await c.query("SELECT pg_advisory_unlock(hashtextextended('dice.mail.notification.dispatch.v1',0))")}catch{broken=true}}c.release(broken)}
  }
 })
}
