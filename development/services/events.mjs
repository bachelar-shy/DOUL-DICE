import {messageFields,messageJoins} from './message-state.mjs';
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function createEvents(db){
  const old=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='room_events'").get();
  if(old&&!old.sql.includes('message.edited')){
    // Preserve event cursors exactly through the additive capability migration.
    db.exec('BEGIN IMMEDIATE');
    try{
      db.exec(`DROP TRIGGER IF EXISTS dice_message_created;
        DROP INDEX IF EXISTS room_events_room_seq;
        ALTER TABLE room_events RENAME TO room_events_v4;
        CREATE TABLE room_events(event_seq INTEGER PRIMARY KEY AUTOINCREMENT,room_id TEXT NOT NULL REFERENCES rooms(id),message_id TEXT NOT NULL REFERENCES messages(id),event_type TEXT NOT NULL CHECK(event_type IN ('message.created','message.edited')),created_at TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0,UNIQUE(message_id,revision));
        INSERT INTO room_events(event_seq,room_id,message_id,event_type,created_at,revision) SELECT event_seq,room_id,message_id,event_type,created_at,0 FROM room_events_v4 ORDER BY event_seq;
        DROP TABLE room_events_v4;`);
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS room_events(
      event_seq INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL REFERENCES rooms(id), message_id TEXT NOT NULL REFERENCES messages(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('message.created','message.edited')), created_at TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0, UNIQUE(message_id,revision)
    );
    CREATE INDEX IF NOT EXISTS room_events_room_seq ON room_events(room_id,event_seq);
    INSERT OR IGNORE INTO room_events(room_id,message_id,event_type,created_at,revision)
      SELECT room_id,id,'message.created',created_at,0 FROM messages ORDER BY seq;
    CREATE TRIGGER IF NOT EXISTS dice_message_created AFTER INSERT ON messages BEGIN
      INSERT INTO room_events(room_id,message_id,event_type,created_at,revision)
        VALUES(NEW.room_id,NEW.id,'message.created',NEW.created_at,0);
    END;
    CREATE TRIGGER IF NOT EXISTS dice_message_edited AFTER INSERT ON message_edits BEGIN
      INSERT INTO room_events(room_id,message_id,event_type,created_at,revision)
        SELECT room_id,id,'message.edited',NEW.edited_at,NEW.revision FROM messages WHERE id=NEW.message_id;
    END;
  `);
  function page(room,raw){
    if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw fail(400,'Invalid event cursor');
    const after=Number(raw);
    // Events are invalidations with the latest projection, not historical payloads.
    const rows=db.prepare('SELECT e.event_seq,e.event_type,e.revision AS event_revision,'+messageFields+' '+messageJoins+' JOIN room_events e ON e.message_id=m.id AND e.room_id=m.room_id WHERE e.room_id=? AND e.event_seq>? ORDER BY e.event_seq LIMIT 101').all(room,after);
    const events=rows.slice(0,100).map(({event_seq,event_type,event_revision,...message})=>({seq:event_seq,type:event_type,revision:event_revision,message}));
    return {events,next:events.at(-1)?.seq??after,more:rows.length>100};
  }
  return {page};
}
