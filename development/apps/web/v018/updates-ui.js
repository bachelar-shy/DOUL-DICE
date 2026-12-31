// Durable event cursors remain authoritative. A per-account long poll wakes sync.
let updateController=null,updateRevision=null,syncRequested=false,readWake=null;
function requestSync(){if(!person)return;synchronizeWorkflowPreferences();refreshProfileDirectory();if(room)sync();else refreshRooms().then(()=>{if(!room&&rooms.length&&document.documentElement.dataset.diceMobile!=='true')choose(rooms[0])}).catch(()=>{})}
function startUpdates(){
 if(updateController)updateController.abort();const control=new AbortController();updateController=control;updateRevision=null;
 async function loop(){
  let recovering=false;
  while(!control.signal.aborted&&person){
   try{
    const q=updateRevision?'?'+new URLSearchParams({epoch:updateRevision.epoch,after:String(updateRevision.revision)}):'';
    const requestToken=token;
    const response=await fetch('/api/updates'+q,{headers:{Authorization:'Bearer '+requestToken},signal:control.signal,cache:'no-store'});
    if(response.status===401){invalidateWebSession(requestToken);break}
    if(!response.ok)throw Error('Update connection failed');
    const next=await response.json();const changed=!updateRevision||next.epoch!==updateRevision.epoch||next.revision!==updateRevision.revision;updateRevision=next;if(changed)document.dispatchEvent(new Event('dice-updates-revision'));requestSync();if(recovering){recovering=false;void resumeDurableQueues().catch(()=>{})}
   }catch(e){if(control.signal.aborted)break;recovering=true;requestSync();await new Promise(resolve=>setTimeout(resolve,1500))}
  }
 }
 loop()
}
function initUpdatesUI(){
 window.addEventListener('focus',()=>{if(windowVisit&&person&&room)requestSync()});
 window.addEventListener('online',()=>{if(person){requestSync();startUpdates()}});
 window.addEventListener('pagehide',()=>updateController?.abort());
 window.addEventListener('pageshow',e=>{if(e.persisted&&person)startUpdates()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')requestSync()});
 $('timeline').addEventListener('scroll',()=>{clearTimeout(readWake);readWake=setTimeout(()=>{if(person&&room&&!entryPending&&cursor>lastRead&&atEnd())requestSync()},120)});
}
