// Notifications are wake hints only; authorized durable revisions remain the
// source of truth. A missed notification or disconnected listener falls back
// to a bounded cursor poll.
export function createPostgresNotifier(pool){
 let generation=0,client=null,starting=null,retry=null,stopped=true;
 const waiters=new Set();
 function wake(){generation++;for(const done of [...waiters])done()}
 function schedule(){if(!stopped&&!retry){retry=setTimeout(()=>{retry=null;void connect()},1000);retry.unref()}}
 function drop(c){
  if(client!==c)return;
  client=null;try{c.release(true)}catch{}wake();schedule()
 }
 async function connect(){
  if(stopped||client||starting)return;
  starting=(async()=>{
   let c;
   try{
    c=await pool.connect();if(stopped){c.release();return}
    client=c;c.on('error',()=>drop(c));c.on('end',()=>drop(c));
    c.on('notification',n=>{if(client===c&&n.channel==='dice_core_changed')wake()});
    await c.query('LISTEN dice_core_changed');
    if(stopped&&client===c){client=null;c.release(true)}
    else wake()
   }catch{if(c&&client===c)drop(c);else if(c)try{c.release(true)}catch{}schedule()}
  })();
  try{await starting}finally{starting=null}
 }
 return {
  start(){stopped=false;void connect()},
  generation:()=>generation,
  wait(version,ms=1000){
   if(stopped||version!==generation)return Promise.resolve();
   return new Promise(resolve=>{
    let timer;const done=()=>{clearTimeout(timer);waiters.delete(done);resolve()};
    waiters.add(done);timer=setTimeout(done,Math.max(1,Math.min(1000,ms)));
   })
  },
  async close(){
   stopped=true;if(retry)clearTimeout(retry);retry=null;wake();
   if(starting)await starting;
   const c=client;client=null;if(c){try{await c.query('UNLISTEN dice_core_changed')}catch{}try{c.release(true)}catch{}}
  }
 };
}
