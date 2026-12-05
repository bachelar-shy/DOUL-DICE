// Current-message projection over immutable original send + versioned edits.
// The edit journal is synthetic development data; production retention is undecided.
const fail=(status,message)=>Object.assign(new Error(message),{status});
export const messageFields="m.seq,m.id,m.room_id,m.sender_id,m.client_id,COALESCE(me.text,m.text) AS text,m.created_at,m.reply_to,COALESCE(me.revision,0) AS revision,me.edited_at,u.name AS sender_name,COALESCE(pe.text,p.text) AS reply_text,pu.name AS reply_sender,mq.start AS quote_start,mq.end AS quote_end,mq.revision AS quote_revision,COALESCE(pe.revision,0) AS quote_source_revision";
export const messageJoins="FROM messages m JOIN users u ON u.id=m.sender_id LEFT JOIN message_edits me ON me.message_id=m.id AND me.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=m.id) LEFT JOIN messages p ON p.id=m.reply_to AND p.room_id=m.room_id LEFT JOIN users pu ON pu.id=p.sender_id LEFT JOIN message_edits pe ON pe.message_id=p.id AND pe.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=p.id) LEFT JOIN message_reply_quotes mq ON mq.message_id=m.id";
// Reply offsets use the same UTF-16 coordinates as JavaScript text selection.
function splitsSurrogate(text,index){
  return index>0&&index<text.length&&(text.charCodeAt(index-1)&0xfc00)===0xd800&&(text.charCodeAt(index)&0xfc00)===0xdc00;
}
export function projectReplyQuote(message){
  const {quote_start:start,quote_end:end,quote_revision:revision,quote_source_revision:current,...result}=message;
  if(start==null)return result;
  const valid=typeof result.reply_text==='string'&&revision===current;
  return {...result,reply_partial:true,reply_range:valid?{start,end,revision}:null,reply_text:valid?result.reply_text.slice(start,end):null,reply_sender:valid?result.reply_sender:null};
}
export function createMessageState(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS message_edits (
      message_id TEXT NOT NULL REFERENCES messages(id), revision INTEGER NOT NULL CHECK(revision>0),
      edit_id TEXT NOT NULL, text TEXT NOT NULL, edited_at TEXT NOT NULL,
      PRIMARY KEY(message_id,revision), UNIQUE(message_id,edit_id)
    );
    CREATE TABLE IF NOT EXISTS message_reply_quotes (
      message_id TEXT PRIMARY KEY REFERENCES messages(id),
      start INTEGER NOT NULL CHECK(start>=0), end INTEGER NOT NULL CHECK(end>start),
      revision INTEGER NOT NULL CHECK(revision>=0)
    );
  `);
  const get=(id)=>db.prepare('SELECT '+messageFields+' '+messageJoins+' WHERE m.id=?').get(id);
  function parseReplyRange(reply,range){
    if(range==null)return null;
    if(!reply||typeof range!=='object'||Array.isArray(range))throw fail(400,'Invalid quote selection');
    const {start,end,revision}=range;
    if(![start,end,revision].every(Number.isSafeInteger)||start<0||end<=start||end>4000||revision<0)throw fail(400,'Invalid quote selection');
    return {start,end,revision};
  }
  function assertReplyRange(reply,range){
    if(!range)return;
    const source=get(reply);
    const {start,end,revision}=range;
    if(source.revision!==revision)throw fail(409,'Quoted message has changed');
    if(end>source.text.length||!source.text.slice(start,end).trim()||splitsSurrogate(source.text,start)||splitsSurrogate(source.text,end))throw fail(400,'Invalid quote selection');
  }
  function originalReplyRange(id){
    return db.prepare('SELECT start,end,revision FROM message_reply_quotes WHERE message_id=?').get(id)??null;
  }
  function putReplyRange(id,range){
    if(range)db.prepare('INSERT INTO message_reply_quotes VALUES(?,?,?,?)').run(id,range.start,range.end,range.revision);
  }
  function edit(room,user,id,data){
    if(typeof data.edit_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.edit_id))throw fail(400,'Valid edit_id required');
    if(!Number.isSafeInteger(data.expected_revision)||data.expected_revision<0)throw fail(400,'Valid expected revision required');
    if(typeof data.text!=='string'||!data.text.trim()||data.text.length>4000)throw fail(400,'Invalid message');
    db.exec('BEGIN IMMEDIATE');
    try{
      const original=db.prepare('SELECT sender_id FROM messages WHERE room_id=? AND id=?').get(room,id);
      if(!original)throw fail(404,'Message not found');
      if(original.sender_id!==user)throw fail(403,'Only the sender may edit this message');
      const previous=db.prepare('SELECT revision,text FROM message_edits WHERE message_id=? AND edit_id=?').get(id,data.edit_id);
      const current=get(id);
      if(previous){
        if(previous.text!==data.text||previous.revision!==data.expected_revision+1)throw fail(409,'Edit idempotency conflict');
        db.exec('COMMIT');return {message:current,replayed:true};
      }
      if(current.revision!==data.expected_revision)throw fail(409,'Message has changed; reload before editing');
      db.prepare('INSERT INTO message_edits(message_id,revision,edit_id,text,edited_at) VALUES(?,?,?,?,?)').run(id,current.revision+1,data.edit_id,data.text,new Date().toISOString());
      const message=get(id);db.exec('COMMIT');
      return {message,replayed:false};
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  return {get,edit,parseReplyRange,assertReplyRange,originalReplyRange,putReplyRange};
}
