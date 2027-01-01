// Bounded room-scoped image metadata cursor. Attachment bytes remain behind
// the normal attachment route, which rechecks visibility on every fetch.
const fail=(status,message)=>Object.assign(new Error(message),{status});
const positive=/^[1-9]\d*$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const epoch=/^[a-f0-9]{32}$/;
const allowed=new Set(['mode','anchor_id','anchor_part','limit','membership_epoch']);
const MAX_GALLERY_PAGE=30;

function one(params,key){const values=params.getAll(key);if(values.length>1)throw fail(400,'Duplicate gallery parameter');return values[0]??null}
export function parseMessageGalleryQuery(searchParams){
 const p=searchParams instanceof URLSearchParams?searchParams:new URLSearchParams(searchParams??'');
 for(const key of p.keys())if(!allowed.has(key))throw fail(400,'Unsupported gallery parameter');
 const mode=one(p,'mode')??'around';if(!['around','before','after'].includes(mode))throw fail(400,'Invalid gallery mode');
 const anchorId=one(p,'anchor_id');if(!anchorId||!uuid.test(anchorId))throw fail(400,'Valid gallery anchor required');
 const rawPart=one(p,'anchor_part')??'0';if(!/^(0|[1-4])$/.test(rawPart))throw fail(400,'Invalid gallery part');
 const rawLimit=one(p,'limit')??'30';if(!positive.test(rawLimit)||!Number.isSafeInteger(Number(rawLimit))||Number(rawLimit)>MAX_GALLERY_PAGE)throw fail(400,'Invalid gallery limit');
 const rawEpoch=one(p,'membership_epoch');if(rawEpoch!==null&&!epoch.test(rawEpoch))throw fail(400,'Invalid membership epoch');
 return {mode,anchorId:anchorId.toLowerCase(),anchorPart:Number(rawPart),limit:Number(rawLimit),membershipEpoch:rawEpoch??undefined};
}

const sqliteRows=`
 SELECT m.seq,m.id,a.filename,a.mime,a.size,a.sha256,0 AS part
 FROM messages m CROSS JOIN message_attachments a CROSS JOIN attachment_inventory i
 WHERE m.room_id=? AND a.mime IN ('image/png','image/jpeg')
   AND a.message_id=m.id AND i.message_id=m.id
   AND EXISTS(SELECT 1 FROM json_each(i.expected_json) e WHERE json_extract(e.value,'$.part')=0 AND json_extract(e.value,'$.filename')=a.filename AND json_extract(e.value,'$.mime')=a.mime AND json_extract(e.value,'$.size')=a.size AND json_extract(e.value,'$.sha256')=a.sha256)
   AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=?)
   AND NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id)
 UNION ALL
 SELECT m.seq,m.id,p.filename,p.mime,p.size,p.sha256,p.part
 FROM messages m CROSS JOIN attachment_parts p CROSS JOIN attachment_inventory i
 WHERE m.room_id=? AND p.mime IN ('image/png','image/jpeg')
   AND p.message_id=m.id AND i.message_id=m.id
   AND EXISTS(SELECT 1 FROM json_each(i.expected_json) e WHERE json_extract(e.value,'$.part')=p.part AND json_extract(e.value,'$.filename')=p.filename AND json_extract(e.value,'$.mime')=p.mime AND json_extract(e.value,'$.size')=p.size AND json_extract(e.value,'$.sha256')=p.sha256)
   AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=?)
   AND NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id)`;

function publicItem(row){return {id:row.id,seq:Number(row.seq),part:Number(row.part),a:{filename:row.filename,mime:row.mime,size:Number(row.size),part:Number(row.part)}}}
function tupleWhere(op){return `(seq ${op} ? OR (seq = ? AND part ${op} ?))`}

export function createSqliteMessageGallery({db,rooms}){
 const isDisabled=db.prepare('SELECT enabled FROM employee_profiles WHERE user_id=?');
 const selectEpoch=db.prepare('SELECT epoch FROM member_epochs WHERE room_id=? AND user_id=?');
 const anchor=db.prepare(`WITH media AS (${sqliteRows}) SELECT * FROM media WHERE id=? AND part=? LIMIT 1`);
 const total=db.prepare(`WITH media AS (${sqliteRows}) SELECT COUNT(*) AS n FROM media`);
 const countBefore=db.prepare(`WITH media AS (${sqliteRows}) SELECT COUNT(*) AS n FROM media WHERE ${tupleWhere('<')}`);
 const before=db.prepare(`WITH media AS (${sqliteRows}) SELECT * FROM media WHERE ${tupleWhere('<')} ORDER BY seq DESC,part DESC LIMIT ?`);
 const after=db.prepare(`WITH media AS (${sqliteRows}) SELECT * FROM media WHERE ${tupleWhere('>')} ORDER BY seq ASC,part ASC LIMIT ?`);
 const bindRoomActor=(room,actor)=>[room,actor,room,actor];
 function query(room,actor,searchParams){
  const q=parseMessageGalleryQuery(searchParams);
  db.exec('BEGIN DEFERRED');
  try{
   if(isDisabled.get(actor)?.enabled===0)throw fail(403,'Account unavailable');
   if(!rooms.member(room,actor))throw fail(403,'Not a room member');
   const membershipEpoch=selectEpoch.get(room,actor)?.epoch;
   if(!membershipEpoch)throw fail(403,'Not a room member');
   if(q.membershipEpoch!==undefined&&q.membershipEpoch!==membershipEpoch)throw fail(403,'Membership changed; review pending image');
   const [r,a,r2,a2]=bindRoomActor(room,actor);
   const anchorRow=anchor.get(r,a,r2,a2,q.anchorId,q.anchorPart);
   if(!anchorRow)throw fail(404,'Image unavailable');
   const totalCount=Number(total.get(r,a,r2,a2).n);
   const anchorOffset=Number(countBefore.get(r,a,r2,a2,anchorRow.seq,anchorRow.seq,anchorRow.part).n);
   let rows,startIndex;
   if(q.mode==='around'){
    const left=Math.floor((q.limit-1)/2),right=q.limit-1-left;
    const older=before.all(r,a,r2,a2,anchorRow.seq,anchorRow.seq,anchorRow.part,left).reverse();
    const newer=after.all(r,a,r2,a2,anchorRow.seq,anchorRow.seq,anchorRow.part,right);
    rows=[...older,anchorRow,...newer];startIndex=anchorOffset-older.length;
   }else if(q.mode==='before'){
    rows=before.all(r,a,r2,a2,anchorRow.seq,anchorRow.seq,anchorRow.part,q.limit).reverse();
    startIndex=rows.length?Number(countBefore.get(r,a,r2,a2,rows[0].seq,rows[0].seq,rows[0].part).n):anchorOffset;
   }else{
    rows=after.all(r,a,r2,a2,anchorRow.seq,anchorRow.seq,anchorRow.part,q.limit);
    startIndex=rows.length?Number(countBefore.get(r,a,r2,a2,rows[0].seq,rows[0].seq,rows[0].part).n):anchorOffset+1;
   }
   db.exec('COMMIT');
   return {room_id:room,membership_epoch:membershipEpoch,mode:q.mode,limit:q.limit,total:totalCount,start_index:startIndex,
    has_before:startIndex>0,has_after:startIndex+rows.length<totalCount,items:rows.map(publicItem)};
  }catch(error){db.exec('ROLLBACK');throw error}
 }
 return {query};
}
