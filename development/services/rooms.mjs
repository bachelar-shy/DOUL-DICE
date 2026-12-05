import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const validId=id=>typeof id==='string'&&/^[a-z][a-z0-9_-]{2,39}$/.test(id);
export function createRooms(db,mode,{fixturePasswords=false}={}){
  if(!db.prepare('PRAGMA table_info(rooms)').all().some(c=>c.name==='kind'))db.exec("ALTER TABLE rooms ADD COLUMN kind TEXT NOT NULL DEFAULT 'group'");
  if(!db.prepare('PRAGMA table_info(rooms)').all().some(c=>c.name==='created_by'))db.exec('ALTER TABLE rooms ADD COLUMN created_by TEXT REFERENCES users(id)');
  db.exec(`
    CREATE TABLE IF NOT EXISTS direct_rooms(pair_key TEXT PRIMARY KEY, room_id TEXT UNIQUE NOT NULL REFERENCES rooms(id));
    CREATE TABLE IF NOT EXISTS personal_chat_flags(room_id TEXT NOT NULL,user_id TEXT NOT NULL,flagged_at TEXT NOT NULL,PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS room_preferences(room_id TEXT NOT NULL,user_id TEXT NOT NULL,pinned INTEGER NOT NULL DEFAULT 0,muted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id));
  `);
  function membershipEpoch(room,user){
    return db.prepare('SELECT epoch FROM member_epochs WHERE room_id=? AND user_id=?').get(room,user)?.epoch;
  }
  function assertMembershipEpoch(room,user,epoch){
    if(!member(room,user))throw fail(403,'Not a room member');
    if(epoch!==undefined&&(typeof epoch!=='string'||!/^([a-f0-9]{32})$/.test(epoch)||membershipEpoch(room,user)!==epoch))throw fail(403,'Membership changed; review pending message');
  }
  const member=(room,user)=>!!db.prepare('SELECT 1 FROM members WHERE room_id=? AND user_id=?').get(room,user);
  function people(id,limit=100){
    return db.prepare(`SELECT u.id,u.name FROM users u LEFT JOIN credentials c ON c.user_id=u.id LEFT JOIN employee_profiles ep ON ep.user_id=u.id
      WHERE COALESCE(ep.enabled,1)=1 AND u.id<>? AND ((?='fixture' AND (u.id IN ('minh','jiwon') OR (?=1 AND c.enabled=1))) OR (?='pilot' AND c.enabled=1))
      ORDER BY u.name,u.id LIMIT ?`).all(id,mode,Number(fixturePasswords),mode,limit);
  }
  function list(id){
    return db.prepare(`
      SELECT r.id,CASE WHEN r.kind='direct' THEN COALESCE((SELECT u.name FROM members mm JOIN users u ON u.id=mm.user_id WHERE mm.room_id=r.id AND mm.user_id<>m.user_id LIMIT 1),r.name) ELSE r.name END AS name,
      (SELECT ep.epoch FROM member_epochs ep WHERE ep.room_id=m.room_id AND ep.user_id=m.user_id) AS membership_epoch,
      r.kind,CASE WHEN r.kind='direct' THEN (SELECT dm.user_id FROM members dm
        WHERE dm.room_id=r.id AND dm.user_id<>m.user_id LIMIT 1) END AS direct_user_id,
      COALESCE(rr.last_seq,0) AS last_read,
      COALESCE((SELECT text FROM group_announcements ga WHERE ga.room_id=r.id),'') AS announcement_text,
      COALESCE((SELECT restrict_sharing FROM group_policies gp WHERE gp.room_id=r.id),0) AS restrict_sharing,
      EXISTS(SELECT 1 FROM personal_unread pu WHERE pu.room_id=r.id AND pu.user_id=m.user_id) AS marked_unread,
      (SELECT COUNT(*) FROM messages x WHERE x.room_id=r.id AND x.seq>COALESCE(rr.last_seq,0) AND x.sender_id<>m.user_id AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=x.id AND v.user_id=m.user_id) AND NOT EXISTS(SELECT 1 FROM message_recalls q WHERE q.message_id=x.id)) AS unread,
      (SELECT COUNT(*) FROM message_mentions a JOIN messages x ON x.id=a.message_id JOIN users u ON u.id=a.user_id LEFT JOIN message_edits e ON e.message_id=x.id AND e.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=x.id) WHERE a.user_id=m.user_id AND x.sender_id<>m.user_id AND x.room_id=r.id AND x.seq>COALESCE(rr.last_seq,0) AND (EXISTS(SELECT 1 FROM message_mention_spans sp WHERE sp.message_id=a.message_id AND sp.user_id=a.user_id AND dice_mention_matches(COALESCE(e.text,x.text),sp.start,sp.end,sp.label)) OR (NOT EXISTS(SELECT 1 FROM message_mention_spans sp WHERE sp.message_id=a.message_id AND sp.user_id=a.user_id) AND instr(COALESCE(e.text,x.text),'@'||u.name)>0)) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=x.id AND v.user_id=m.user_id) AND NOT EXISTS(SELECT 1 FROM message_recalls q WHERE q.message_id=x.id)) AS mentions,
      COALESCE(last.seq,0) AS last_seq,
      EXISTS(SELECT 1 FROM personal_archives ar WHERE ar.room_id=r.id AND ar.user_id=m.user_id AND NOT EXISTS(SELECT 1 FROM messages newer WHERE newer.room_id=r.id AND newer.seq>ar.last_seq AND NOT EXISTS(SELECT 1 FROM message_visibility vv WHERE vv.message_id=newer.id AND vv.user_id=m.user_id) AND NOT EXISTS(SELECT 1 FROM message_recalls qq WHERE qq.message_id=newer.id))) AS archived,
      EXISTS(SELECT 1 FROM synced_drafts sd WHERE sd.room_id=r.id AND sd.user_id=m.user_id AND length(trim(sd.text))>0) AS has_draft,
      COALESCE(pref.pinned,0) AS pinned,COALESCE(pref.muted,0) AS muted,
      (SELECT f.flagged_at FROM personal_chat_flags f WHERE f.room_id=r.id AND f.user_id=m.user_id) AS flagged_at,
      CASE WHEN recalled.message_id IS NOT NULL THEN 'Message recalled' ELSE COALESCE(edit.text,last.text,'') END AS last_message_text,
      CASE WHEN recalled.message_id IS NOT NULL THEN 1 ELSE 0 END AS last_message_recalled,
      COALESCE(last_sender.name,'') AS last_message_sender,
      last.created_at AS last_message_at,
      (SELECT COUNT(*) FROM members mm WHERE mm.room_id=r.id) AS member_count
      FROM rooms r JOIN members m ON r.id=m.room_id
      LEFT JOIN room_reads rr ON rr.room_id=r.id AND rr.user_id=m.user_id
      LEFT JOIN room_preferences pref ON pref.room_id=r.id AND pref.user_id=m.user_id
      LEFT JOIN messages last ON last.seq=(SELECT MAX(x.seq) FROM messages x WHERE x.room_id=r.id AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=x.id AND v.user_id=m.user_id))
      LEFT JOIN message_recalls recalled ON recalled.message_id=last.id
      LEFT JOIN users last_sender ON last_sender.id=last.sender_id
      LEFT JOIN message_edits edit ON edit.message_id=last.id AND edit.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=last.id)
      WHERE m.user_id=? ORDER BY COALESCE(pref.pinned,0) DESC,last_seq DESC,r.id`).all(id);
  }
  function create(id,data){
    if(!['direct','group'].includes(data.kind)||!Array.isArray(data.members)||data.members.length>99||
      data.members.some(x=>!validId(x)))throw fail(400,'Invalid chat request');
    const chosen=[...new Set(data.members.filter(x=>x!==id))];
    if(data.kind==='direct'&&chosen.length!==1||data.kind==='group'&&chosen.length<1)throw fail(400,'Select valid members');
    const allowed=new Set(people(id).map(x=>x.id));
    if(chosen.some(x=>!allowed.has(x)))throw fail(400,'Unknown or disabled member');
    const name=data.kind==='direct'?'Direct chat':typeof data.name==='string'?data.name.trim():'';
    if(!name||name.length>100)throw fail(400,'Chat name required');
    const pair=data.kind==='direct'?[id,...chosen].sort().join(':'):null;
    db.exec('BEGIN IMMEDIATE');
    try{
      const existing=pair&&db.prepare('SELECT room_id FROM direct_rooms WHERE pair_key=?').get(pair);
      let rid=existing?.room_id;
      if(!rid){
        rid=randomUUID();
        db.prepare('INSERT INTO rooms(id,name,kind,created_by) VALUES(?,?,?,?)').run(rid,name,data.kind,id);
        const add=db.prepare('INSERT INTO members(room_id,user_id) VALUES(?,?)');
        for(const u of [id,...chosen])add.run(rid,u);
        if(pair)db.prepare('INSERT INTO direct_rooms VALUES(?,?)').run(pair,rid);
      }
      db.exec('COMMIT');
      return {room:list(id).find(r=>r.id===rid),replayed:!!existing};
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  function preferences(id,room,data){
    if(!member(room,id))throw fail(403,'Not a room member');
    if(typeof data.pinned!=='boolean'||typeof data.muted!=='boolean')throw fail(400,'Boolean preferences required');
    db.prepare(`INSERT INTO room_preferences VALUES(?,?,?,?)
      ON CONFLICT(room_id,user_id) DO UPDATE SET pinned=excluded.pinned,muted=excluded.muted`).run(room,id,Number(data.pinned),Number(data.muted));
    return {room:list(id).find(r=>r.id===room)};
  }
  function flag(id,room,data){
    if(!member(room,id))throw fail(403,'Not a room member');
    if(typeof data.active!=='boolean')throw fail(400,'Boolean state required');
    if(data.active)db.prepare('INSERT OR IGNORE INTO personal_chat_flags VALUES(?,?,?)').run(room,id,new Date().toISOString());
    else db.prepare('DELETE FROM personal_chat_flags WHERE room_id=? AND user_id=?').run(room,id);
    return {room:list(id).find(r=>r.id===room)};
  }
  return {member,list,people,create,preferences,flag,assertMembershipEpoch};
}
