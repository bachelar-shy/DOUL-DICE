// Additive read-only bounded message window API (DICE-REA-M01 Phase A).
// Independent DICE contract: bounded room timeline positioning with atomic
// event watermark handoff for initial snapshots, without mutating legacy
// /messages (history) or /events contracts.
import {messageFields,messageJoins} from './message-state.mjs';

const fail=(status,message)=>Object.assign(new Error(message),{status});
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const positiveInt=/^[1-9]\d*$/;
const epochHex=/^[a-f0-9]{32}$/;

export const DEFAULT_WINDOW_LIMIT=50;
export const MAX_WINDOW_LIMIT=100;
export const WINDOW_MODES=Object.freeze(['latest','before','after','around','first_unread']);
const ALLOWED_PARAMS=new Set(['mode','limit','anchor_seq','anchor_id','membership_epoch']);

function singleParam(params,name){
  const values=params.getAll(name);
  if(values.length>1)throw fail(400,'Duplicate window parameter');
  return values.length?values[0]:null;
}

export function parseWindowQuery(searchParams){
  const params=searchParams instanceof URLSearchParams?searchParams:new URLSearchParams(searchParams??'');
  for(const key of params.keys()){
    if(!ALLOWED_PARAMS.has(key))throw fail(400,'Unsupported window parameter');
  }
  const rawMode=singleParam(params,'mode');
  const mode=rawMode===null?'latest':rawMode;
  if(!WINDOW_MODES.includes(mode))throw fail(400,'Invalid window mode');

  const rawLimit=singleParam(params,'limit');
  let limit=DEFAULT_WINDOW_LIMIT;
  if(rawLimit!==null){
    if(!positiveInt.test(rawLimit))throw fail(400,'Invalid window limit');
    const parsed=Number(rawLimit);
    if(!Number.isSafeInteger(parsed)||parsed<1||parsed>MAX_WINDOW_LIMIT)throw fail(400,'Invalid window limit');
    limit=parsed;
  }

  const rawAnchorSeq=singleParam(params,'anchor_seq');
  const rawAnchorId=singleParam(params,'anchor_id');
  let anchorSeq=null;
  let anchorId=null;
  if(rawAnchorSeq!==null){
    if(!positiveInt.test(rawAnchorSeq))throw fail(400,'Invalid anchor sequence');
    const parsed=Number(rawAnchorSeq);
    if(!Number.isSafeInteger(parsed)||parsed<1)throw fail(400,'Invalid anchor sequence');
    anchorSeq=parsed;
  }
  if(rawAnchorId!==null){
    if(!uuid.test(rawAnchorId))throw fail(400,'Invalid anchor message id');
    anchorId=rawAnchorId.toLowerCase();
  }

  if(mode==='latest'||mode==='first_unread'){
    if(anchorSeq!==null||anchorId!==null)throw fail(400,'Anchor is not allowed for this window mode');
  }else{
    if(anchorSeq===null&&anchorId===null)throw fail(400,'Window anchor required');
    if(anchorSeq!==null&&anchorId!==null)throw fail(400,'Specify either anchor_seq or anchor_id, not both');
  }

  const rawEpoch=singleParam(params,'membership_epoch');
  let membershipEpoch=undefined;
  if(rawEpoch!==null){
    if(!epochHex.test(rawEpoch))throw fail(400,'Invalid membership epoch');
    membershipEpoch=rawEpoch;
  }

  return {mode,limit,anchorSeq,anchorId,membershipEpoch};
}

// Compute balanced before/after slices around a resolved anchor with edge
// backfill so the returned window never exceeds `limit` and accurately reports
// whether additional messages exist on either side.
// Expects `beforeDesc` ordered by seq DESC (length <= limit) and `afterAsc`
// ordered by seq ASC (length <= limit).
export function sliceAroundAnchor(beforeDesc,anchorRow,afterAsc,limit){
  const beforeTarget=Math.floor((limit-1)/2);
  const afterTarget=limit-1-beforeTarget;
  let takeBefore=Math.min(beforeDesc.length,beforeTarget);
  let takeAfter=Math.min(afterAsc.length,afterTarget);
  let remaining=(limit-1)-takeBefore-takeAfter;
  if(remaining>0&&beforeDesc.length>takeBefore){
    const extra=Math.min(remaining,beforeDesc.length-takeBefore);
    takeBefore+=extra;
    remaining-=extra;
  }
  if(remaining>0&&afterAsc.length>takeAfter){
    const extra=Math.min(remaining,afterAsc.length-takeAfter);
    takeAfter+=extra;
  }
  const rows=[
    ...beforeDesc.slice(0,takeBefore).reverse(),
    anchorRow,
    ...afterAsc.slice(0,takeAfter)
  ];
  return {
    rows,
    hasOlder:beforeDesc.length>takeBefore,
    hasNewer:afterAsc.length>takeAfter
  };
}

export function buildWindowResponse({
  roomId,
  mode,
  positionedBy,
  limit,
  membershipEpoch,
  messages,
  hasOlder,
  hasNewer,
  anchor=null,
  firstUnread=null,
  eventWatermark=null,
  eventCursorEligible=false
}){
  if(!Array.isArray(messages)||messages.length>limit||limit>MAX_WINDOW_LIMIT){
    throw fail(500,'Window size invariant violated');
  }
  if(typeof membershipEpoch!=='string'||!epochHex.test(membershipEpoch)){
    throw fail(500,'Membership epoch invariant violated');
  }
  const seenIds=new Set();
  let previousSeq=0;
  for(const m of messages){
    if(!m||m.room_id!==roomId||!Number.isSafeInteger(m.seq)||m.seq<=previousSeq||typeof m.id!=='string'||seenIds.has(m.id)){
      throw fail(500,'Window ordering invariant violated');
    }
    previousSeq=m.seq;
    seenIds.add(m.id);
  }
  const initialMode=mode==='latest'||mode==='first_unread';
  if(initialMode){
    if(eventCursorEligible!==true||!Number.isSafeInteger(eventWatermark)||eventWatermark<0){
      throw fail(500,'Event watermark invariant violated');
    }
  }else{
    if(eventCursorEligible!==false||eventWatermark!==null){
      throw fail(500,'Non-initial window must not emit event cursor watermark');
    }
  }
  return {
    room_id:roomId,
    mode,
    positioned_by:positionedBy,
    limit,
    max_limit:MAX_WINDOW_LIMIT,
    membership_epoch:membershipEpoch,
    messages,
    bounds:{
      oldest_seq:messages.length?messages[0].seq:null,
      newest_seq:messages.length?messages[messages.length-1].seq:null,
      count:messages.length
    },
    has_older:Boolean(hasOlder),
    has_newer:Boolean(hasNewer),
    anchor:anchor?{seq:anchor.seq,id:anchor.id}:null,
    first_unread:firstUnread,
    event_watermark:eventWatermark,
    event_cursor_eligible:eventCursorEligible
  };
}

export function createSqliteMessageWindow({db,rooms,project}){
  const selectBySeq=db.prepare('SELECT '+messageFields+' '+messageJoins+' WHERE m.room_id=? AND m.seq=?');
  const selectById=db.prepare('SELECT '+messageFields+' '+messageJoins+' WHERE m.room_id=? AND m.id=?');
  const selectLatest=db.prepare('SELECT '+messageFields+' '+messageJoins+' WHERE m.room_id=? ORDER BY m.seq DESC LIMIT ?');
  const selectBefore=db.prepare('SELECT '+messageFields+' '+messageJoins+' WHERE m.room_id=? AND m.seq<? ORDER BY m.seq DESC LIMIT ?');
  const selectAfter=db.prepare('SELECT '+messageFields+' '+messageJoins+' WHERE m.room_id=? AND m.seq>? ORDER BY m.seq ASC LIMIT ?');
  const selectWatermark=db.prepare('SELECT COALESCE(MAX(event_seq),0) AS watermark FROM room_events WHERE room_id=?');
  const verifyEvent=db.prepare('SELECT 1 AS ok FROM room_events WHERE room_id=? AND message_id=? AND revision=? AND event_seq<=?');
  const selectEpoch=db.prepare('SELECT epoch FROM member_epochs WHERE room_id=? AND user_id=?');
  const selectLastRead=db.prepare('SELECT last_seq FROM room_reads WHERE room_id=? AND user_id=?');
  const selectFirstUnread=db.prepare(`
    SELECT m.seq,m.id FROM messages m
    WHERE m.room_id=? AND m.seq>? AND m.sender_id<>?
      AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=?)
      AND NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id)
    ORDER BY m.seq ASC LIMIT 1
  `);
  const isHidden=db.prepare('SELECT 1 FROM message_visibility WHERE message_id=? AND user_id=?');
  const isRecalled=db.prepare('SELECT 1 FROM message_recalls WHERE message_id=?');
  const isDisabled=db.prepare('SELECT enabled FROM employee_profiles WHERE user_id=?');

  function verifySnapshotCoverage(room,rows,watermark){
    for(const row of rows){
      if(!verifyEvent.get(room,row.id,row.revision,watermark)){
        throw fail(500,'Event watermark consistency check failed');
      }
    }
  }

  function resolveInRoomAnchor(room,anchorSeq,anchorId){
    const row=anchorSeq!==null?selectBySeq.get(room,anchorSeq):selectById.get(room,anchorId);
    if(!row)throw fail(404,'Anchor message not found');
    return row;
  }

  function query(room,actor,searchParams,{hybridWorkspace=false}={}){
    const q=parseWindowQuery(searchParams);
    if(hybridWorkspace&&q.mode==='first_unread'){
      throw fail(501,'first_unread window requires unified room read storage');
    }
    // Single DEFERRED read transaction pins a consistent WAL snapshot across
    // authorization, epoch check, watermark read, window fetch, and projection.
    db.exec('BEGIN DEFERRED');
    try{
      if(isDisabled.get(actor)?.enabled===0)throw fail(403,'Account unavailable');
      if(!rooms.member(room,actor))throw fail(403,'Not a room member');
      const epochRow=selectEpoch.get(room,actor);
      if(!epochRow?.epoch)throw fail(403,'Not a room member');
      if(q.membershipEpoch!==undefined&&epochRow.epoch!==q.membershipEpoch){
        throw fail(403,'Membership changed; review pending message');
      }
      const membershipEpoch=epochRow.epoch;

      if(q.mode==='latest'){
        const watermark=selectWatermark.get(room).watermark;
        const fetched=selectLatest.all(room,q.limit+1);
        const hasOlder=fetched.length>q.limit;
        const rows=fetched.slice(0,q.limit).reverse();
        verifySnapshotCoverage(room,rows,watermark);
        const messages=rows.map(m=>project(m,actor));
        db.exec('COMMIT');
        return buildWindowResponse({
          roomId:room,mode:q.mode,positionedBy:'latest',limit:q.limit,membershipEpoch,
          messages,hasOlder,hasNewer:false,anchor:null,firstUnread:null,
          eventWatermark:watermark,eventCursorEligible:true
        });
      }

      if(q.mode==='first_unread'){
        const watermark=selectWatermark.get(room).watermark;
        const lastRead=selectLastRead.get(room,actor)?.last_seq??0;
        const unread=selectFirstUnread.get(room,lastRead,actor,actor);
        if(!unread){
          const fetched=selectLatest.all(room,q.limit+1);
          const hasOlder=fetched.length>q.limit;
          const rows=fetched.slice(0,q.limit).reverse();
          verifySnapshotCoverage(room,rows,watermark);
          const messages=rows.map(m=>project(m,actor));
          db.exec('COMMIT');
          return buildWindowResponse({
            roomId:room,mode:q.mode,positionedBy:'latest_fallback',limit:q.limit,membershipEpoch,
            messages,hasOlder,hasNewer:false,anchor:null,
            firstUnread:{last_read:lastRead,seq:null,id:null},
            eventWatermark:watermark,eventCursorEligible:true
          });
        }
        const anchorRow=selectBySeq.get(room,unread.seq);
        if(!anchorRow)throw fail(500,'Window anchor consistency check failed');
        const beforeDesc=selectBefore.all(room,anchorRow.seq,q.limit);
        const afterAsc=selectAfter.all(room,anchorRow.seq,q.limit);
        const sliced=sliceAroundAnchor(beforeDesc,anchorRow,afterAsc,q.limit);
        verifySnapshotCoverage(room,sliced.rows,watermark);
        const messages=sliced.rows.map(m=>project(m,actor));
        db.exec('COMMIT');
        return buildWindowResponse({
          roomId:room,mode:q.mode,positionedBy:'first_unread',limit:q.limit,membershipEpoch,
          messages,hasOlder:sliced.hasOlder,hasNewer:sliced.hasNewer,
          anchor:{seq:anchorRow.seq,id:anchorRow.id},
          firstUnread:{last_read:lastRead,seq:anchorRow.seq,id:anchorRow.id},
          eventWatermark:watermark,eventCursorEligible:true
        });
      }

      const anchorRow=resolveInRoomAnchor(room,q.anchorSeq,q.anchorId);

      if(q.mode==='before'){
        const fetched=selectBefore.all(room,anchorRow.seq,q.limit+1);
        const hasOlder=fetched.length>q.limit;
        const rows=fetched.slice(0,q.limit).reverse();
        const messages=rows.map(m=>project(m,actor));
        db.exec('COMMIT');
        return buildWindowResponse({
          roomId:room,mode:q.mode,positionedBy:'before',limit:q.limit,membershipEpoch,
          messages,hasOlder,hasNewer:true,anchor:{seq:anchorRow.seq,id:anchorRow.id},
          firstUnread:null,eventWatermark:null,eventCursorEligible:false
        });
      }

      if(q.mode==='after'){
        const fetched=selectAfter.all(room,anchorRow.seq,q.limit+1);
        const hasNewer=fetched.length>q.limit;
        const rows=fetched.slice(0,q.limit);
        const messages=rows.map(m=>project(m,actor));
        db.exec('COMMIT');
        return buildWindowResponse({
          roomId:room,mode:q.mode,positionedBy:'after',limit:q.limit,membershipEpoch,
          messages,hasOlder:true,hasNewer,anchor:{seq:anchorRow.seq,id:anchorRow.id},
          firstUnread:null,eventWatermark:null,eventCursorEligible:false
        });
      }

      // mode === 'around': reject recalled or actor-hidden anchors (matches link-check/active).
      if(isRecalled.get(anchorRow.id)||isHidden.get(anchorRow.id,actor)){
        throw fail(409,'Message unavailable');
      }
      const beforeDesc=selectBefore.all(room,anchorRow.seq,q.limit);
      const afterAsc=selectAfter.all(room,anchorRow.seq,q.limit);
      const sliced=sliceAroundAnchor(beforeDesc,anchorRow,afterAsc,q.limit);
      const messages=sliced.rows.map(m=>project(m,actor));
      db.exec('COMMIT');
      return buildWindowResponse({
        roomId:room,mode:q.mode,positionedBy:'around',limit:q.limit,membershipEpoch,
        messages,hasOlder:sliced.hasOlder,hasNewer:sliced.hasNewer,
        anchor:{seq:anchorRow.seq,id:anchorRow.id},
        firstUnread:null,eventWatermark:null,eventCursorEligible:false
      });
    }catch(e){
      try{db.exec('ROLLBACK')}catch{}
      throw e;
    }
  }

  return {query};
}
