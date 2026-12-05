// Recording completion/archival is isolated from media reconciliation and HTTP request latency.
// A PostgreSQL advisory lock prevents two workers from compressing the same spool.
import {EgressStatus} from 'livekit-server-sdk';
export function createMeetingRecordingWorker(pool,{media,archive}){
 let active=false,stopped=false,timer,abort;
 const lockKey=741923;
 async function change(c,job,state,extra={}){
  await c.query('BEGIN');
  try{
   if(state==='ready')await c.query("UPDATE dice_meeting_recordings SET state='ready',bytes=$2,sha256=$3,format=$4,duration_seconds=$5,error_code=NULL,updated_at=now() WHERE id=$1",[job.id,extra.bytes,extra.sha256,extra.format,extra.durationSeconds]);
   else await c.query('UPDATE dice_meeting_recordings SET state=$2,error_code=$3,updated_at=now() WHERE id=$1',[job.id,state,extra.error??null]);
   await c.query("UPDATE dice_meetings SET recording_state=$3,version=version+1 WHERE id=$1 AND recording_id=$2",[job.meeting_id,job.id,state==='processing'?'stopping':state]);
   await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK');throw e}
 }
 async function runOnce(){
  if(active||stopped)return;active=true;
  let c,owned=false;
  try{
   c=await pool.connect();owned=(await c.query('SELECT pg_try_advisory_lock($1) AS ok',[lockKey])).rows[0].ok;
   if(!owned)return;
   const jobs=(await c.query("SELECT id,meeting_id,kind,egress_id,state,retry_count FROM dice_meeting_recordings WHERE state IN ('starting','recording','stopping','processing') AND next_attempt_at<=now() ORDER BY CASE WHEN state='processing' THEN 1 ELSE 0 END,updated_at LIMIT 8")).rows;
   // Status checks stay small; only one hardware encode per turn.
   let encoded=false;
   for(const job of jobs){
    if(stopped)break;
    try{
     if(job.state!=='processing'){
      const e=await media.recordingStatus(job.egress_id);if(!e)continue;
      if(e.status===EgressStatus.EGRESS_COMPLETE){await change(c,job,'processing');job.state='processing'}
      else if([EgressStatus.EGRESS_FAILED,EgressStatus.EGRESS_ABORTED,EgressStatus.EGRESS_LIMIT_REACHED].includes(e.status)){await change(c,job,'failed',{error:'egress_failed'});continue}
      else {if(job.state==='starting'&&e.status===EgressStatus.EGRESS_ACTIVE){await c.query("UPDATE dice_meeting_recordings SET state='recording',updated_at=now() WHERE id=$1 AND state='starting'",[job.id]);await c.query("UPDATE dice_meetings SET recording_state='recording',version=version+1 WHERE id=$1 AND recording_id=$2 AND recording_state='starting'",[job.meeting_id,job.id])}if(job.state==='stopping'&&e.status===EgressStatus.EGRESS_ACTIVE)await media.recordingStop(job.egress_id).catch(()=>{});continue}
     }
     if(encoded)continue;encoded=true;
     const result=await archive.archive({id:job.id,kind:job.kind,signal:abort?.signal});
     await change(c,job,'ready',result)
    }catch(e){
     if(!stopped)await c.query("UPDATE dice_meeting_recordings SET retry_count=retry_count+1,next_attempt_at=now()+($2*interval '1 second'),error_code='archive_or_provider_retry',updated_at=now() WHERE id=$1",[job.id,Math.min(600,15*2**Math.min(Number(job.retry_count),6))]);
    }
   }
  }finally{if(c){if(owned)await c.query('SELECT pg_advisory_unlock($1)',[lockKey]).catch(()=>{});c.release()}active=false}
 }
 return {runOnce,start(){stopped=false;abort=new AbortController();timer=setInterval(()=>void runOnce().catch(()=>{}),5000);timer.unref()},async close(){stopped=true;clearInterval(timer);abort?.abort();while(active)await new Promise(r=>setTimeout(r,50))}}
}
