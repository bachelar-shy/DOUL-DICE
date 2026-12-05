// Incremental PostgreSQL workspace repository. The caller supplies a connection pool.
const fail=(status,message)=>Object.assign(new Error(message),{status});

function jsonInteger(raw) {
 const value=Number(raw);
 if(!Number.isSafeInteger(value)||value<0)throw fail(500,'Database response out of range');
 return value;
}

const filterModes=['all','unread','mentions','group','direct','flagged','pinned','muted','archived'];
export const defaultChatListPreferences=()=>({feed:'full',filters:{order:[...filterModes],disabled:[]}});
function normalizeChanges(body){
 const {changes,initialize=false}=body;
 if(typeof initialize!=='boolean'||!changes||typeof changes!=='object'||Array.isArray(changes))throw fail(400,'Invalid chat list preferences');
 const keys=Object.keys(changes);
 if(!keys.length||keys.some(key=>!['feed','filters'].includes(key)))throw fail(400,'Invalid chat list preferences');
 const next={};
 if(keys.includes('feed')){
  if(!['full','icons','hidden'].includes(changes.feed))throw fail(400,'Invalid filter display mode');
  next.feed=changes.feed;
 }
 if(keys.includes('filters')){
  const {order,disabled}=changes.filters??{};
  if(!Array.isArray(order)||order.length!==filterModes.length||order[0]!=='all'||new Set(order).size!==order.length||order.some(mode=>!filterModes.includes(mode))||!Array.isArray(disabled)||disabled.length>=filterModes.length||new Set(disabled).size!==disabled.length||disabled.some(mode=>mode==='all'||!filterModes.includes(mode)))throw fail(400,'Invalid filter list');
  next.filters={order,disabled:order.filter(mode=>disabled.includes(mode))};
 }
 return {next,initialize};
}
export function createPostgresWorkspace(pool,{onPreferenceChange=null}={}){
 return {
  async chatList(user){
   const {rows:[row]}=await pool.query('SELECT version,preferences FROM chat_list_preferences WHERE user_id=$1',[user]);
   return row?{version:jsonInteger(row.version),preferences:JSON.parse(row.preferences)}:null;
  },
  async saveChatList(user,body){
   const {next,initialize}=normalizeChanges(body);
   return withPgTransaction(pool,async client=>{
    if(!(await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user])).rowCount)throw fail(403,'Unknown account');
    const {rows:[row]}=await client.query('SELECT version,preferences FROM chat_list_preferences WHERE user_id=$1',[user]);
    const old=row?{version:jsonInteger(row.version),preferences:JSON.parse(row.preferences)}:{version:0,preferences:defaultChatListPreferences()};
    if(initialize&&old.version)return {changed:false,...old};
    const preferences={...old.preferences,...next};
    if(old.version&&JSON.stringify(preferences)===JSON.stringify(old.preferences))return {changed:false,...old};
    const version=old.version+1;
    await client.query('INSERT INTO chat_list_preferences VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET version=excluded.version,preferences=excluded.preferences',[user,version,JSON.stringify(preferences)]);
    if(onPreferenceChange)await onPreferenceChange(client,user);
    return {changed:true,version,preferences};
   });
  },
  async markRead(room,actor,seq){
   if(!Number.isSafeInteger(seq)||seq<0)throw fail(400,'Invalid room cursor');
   return withPgTransaction(pool,async client=>{
    if(!(await client.query('SELECT 1 FROM members WHERE room_id=$1 AND user_id=$2 FOR UPDATE',[room,actor])).rowCount)throw fail(403,'Not a room member');
    if(seq!==0&&!(await client.query('SELECT 1 FROM messages WHERE room_id=$1 AND seq=$2',[room,seq])).rowCount)throw fail(400,'Invalid room cursor');
    const {rows:[old]}=await client.query('SELECT last_seq FROM room_reads WHERE room_id=$1 AND user_id=$2',[room,actor]);
    const before=jsonInteger(old?.last_seq??0);
    const {rows:[updated]}=await client.query('INSERT INTO room_reads VALUES($1,$2,$3) ON CONFLICT(room_id,user_id) DO UPDATE SET last_seq=GREATEST(room_reads.last_seq,excluded.last_seq) RETURNING last_seq',[room,actor,seq]);
    const last_seq=jsonInteger(updated.last_seq);
    return {last_seq,changed:last_seq>before};
   });
  },
  async roomReaders(room,actor){
   const {rows}=await pool.query(
    'SELECT m.user_id,u.name,COALESCE(rr.last_seq,0) AS last_seq FROM members m JOIN users u ON u.id=m.user_id LEFT JOIN room_reads rr ON rr.room_id=m.room_id AND rr.user_id=m.user_id WHERE m.room_id=$1 AND EXISTS(SELECT 1 FROM members auth WHERE auth.room_id=$1 AND auth.user_id=$2) ORDER BY m.user_id COLLATE "C"',
    [room,actor]);
   if(!rows.length)throw fail(403,'Not a room member');
   return rows.map(row=>({...row,last_seq:jsonInteger(row.last_seq)}));
  }
 };
}

export async function withPgTransaction(pool,work,{maxAttempts=3,isolation='READ COMMITTED'}={}){
 if(!Number.isSafeInteger(maxAttempts)||maxAttempts<1||maxAttempts>5||!['READ COMMITTED','SERIALIZABLE'].includes(isolation))throw new TypeError('Invalid PostgreSQL transaction options');
 for(let attempt=1;attempt<=maxAttempts;attempt++){
  const client=await pool.connect();
  let discard=false;
  try{
   await client.query('BEGIN ISOLATION LEVEL '+isolation);
   const output=await work(client,attempt);
   await client.query('COMMIT');
   return output;
  }catch(e){
   try{await client.query('ROLLBACK');}catch{discard=true;}
   if(attempt===maxAttempts||discard||!['40001','40P01'].includes(e.code))throw e;
  }finally{
   client.release(discard);
  }
  await new Promise(resolve=>setTimeout(resolve,10*attempt));
 }
}
