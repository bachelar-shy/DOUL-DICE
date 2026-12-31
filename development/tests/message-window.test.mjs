import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createDice} from '../services/server.mjs';
import {
  DEFAULT_WINDOW_LIMIT,
  MAX_WINDOW_LIMIT,
  parseWindowQuery,
  sliceAroundAnchor,
  buildWindowResponse
} from '../services/message-window.mjs';
import {createPostgresMessages,windowSql} from '../services/postgres-messages.mjs';
import {createCoreRoutes} from '../services/postgres-core-routes.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');

// In-process HTTP dispatch through the real server.mjs request listener
// (exercises Host, Origin, Bearer auth, routing, status, and response headers
// without requiring loopback TCP connect in restricted sandboxes).
function makeLocalClient(svc,base){
  const host=new URL(base).host;
  return async function call(path,{method='GET',token,data,origin,customHost}={}){
    const raw=data===undefined?null:Buffer.from(JSON.stringify(data),'utf8');
    const req=Readable.from(raw?[raw]:[]);
    req.url=path;
    req.method=method;
    req.headers={
      host:customHost??host,
      ...(token?{authorization:'Bearer '+token}:{}),
      ...(raw?{'content-type':'application/json','content-length':String(raw.length)}:{}),
      ...(origin?{origin}:{})
    };
    const res=new EventEmitter();
    res.headersSent=false;
    res.destroyed=false;
    res.statusCode=200;
    const chunks=[];
    const headers={};
    let resolveDone;
    const done=new Promise(r=>{resolveDone=r;});
    res.writeHead=(status,hdrs={})=>{
      res.statusCode=status;
      res.headersSent=true;
      for(const [k,v] of Object.entries(hdrs))headers[k.toLowerCase()]=String(v);
      return res;
    };
    res.write=chunk=>{chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));return true;};
    res.end=chunk=>{
      if(chunk!==undefined)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));
      res.headersSent=true;
      res.emit('finish');
      resolveDone();
    };
    res.destroy=()=>{res.destroyed=true;resolveDone();};
    svc.dispatch(req,res);
    await done;
    const text=Buffer.concat(chunks).toString('utf8');
    let parsed=text;
    if((headers['content-type']||'').includes('application/json')){
      parsed=JSON.parse(text);
    }
    return {status:res.statusCode,headers,data:parsed};
  };
}

function seedMessagesBulk(dbPath,roomId,count,{senderIds=['minh','jiwon']}={}){
  const db=new DatabaseSync(dbPath);
  try{
    db.exec('BEGIN IMMEDIATE');
    const insertMsg=db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at,reply_to) VALUES(?,?,?,?,?,?,NULL)');
    const baseTime=Date.UTC(2027,0,1,0,0,0);
    const ids=[];
    for(let i=1;i<=count;i++){
      const id=randomUUID();
      const sender=senderIds[(i-1)%senderIds.length];
      insertMsg.run(id,roomId,sender,randomUUID(),`SYNTHETIC msg ${i}`,new Date(baseTime+i*1000).toISOString());
      ids.push(id);
    }
    db.exec('COMMIT');
    return ids;
  }catch(e){
    try{db.exec('ROLLBACK')}catch{}
    throw e;
  }finally{
    db.close();
  }
}

test('unit: parseWindowQuery validates modes, bounds, anchors, epochs and rejects malformed/unsupported params',()=>{
  assert.deepEqual(parseWindowQuery(''),{
    mode:'latest',limit:DEFAULT_WINDOW_LIMIT,anchorSeq:null,anchorId:null,membershipEpoch:undefined
  });
  const uid=randomUUID();
  const epoch='0123456789abcdef0123456789abcdef';
  assert.deepEqual(parseWindowQuery(`mode=around&limit=100&anchor_id=${uid.toUpperCase()}&membership_epoch=${epoch}`),{
    mode:'around',limit:100,anchorSeq:null,anchorId:uid.toLowerCase(),membershipEpoch:epoch
  });
  assert.deepEqual(parseWindowQuery('mode=before&limit=1&anchor_seq=42'),{
    mode:'before',limit:1,anchorSeq:42,anchorId:null,membershipEpoch:undefined
  });
  assert.deepEqual(parseWindowQuery('mode=after&anchor_seq=7'),{
    mode:'after',limit:DEFAULT_WINDOW_LIMIT,anchorSeq:7,anchorId:null,membershipEpoch:undefined
  });
  assert.deepEqual(parseWindowQuery('mode=first_unread&limit=25'),{
    mode:'first_unread',limit:25,anchorSeq:null,anchorId:null,membershipEpoch:undefined
  });

  const invalid=[
    'mode=',
    'mode=unknown',
    'mode=offset',
    'limit=0',
    'limit=-1',
    'limit=01',
    'limit=101',
    'limit=99999',
    'limit=1.5',
    'limit=abc',
    'limit=',
    'offset=10',
    'skip=5',
    'page=2',
    'q=hello',
    'search=hello',
    'after=0',
    'before=10',
    'cursor=5',
    'actor=minh',
    'mode=latest&mode=before',
    'limit=10&limit=20',
    'mode=latest&anchor_seq=1',
    `mode=latest&anchor_id=${uid}`,
    'mode=first_unread&anchor_seq=1',
    `mode=first_unread&anchor_id=${uid}`,
    'mode=before',
    'mode=after',
    'mode=around',
    `mode=before&anchor_seq=1&anchor_id=${uid}`,
    `mode=after&anchor_seq=1&anchor_id=${uid}`,
    `mode=around&anchor_seq=1&anchor_id=${uid}`,
    'mode=before&anchor_seq=0',
    'mode=before&anchor_seq=-5',
    'mode=before&anchor_seq=01',
    'mode=before&anchor_seq=abc',
    'mode=before&anchor_seq=999999999999999999999999',
    'mode=around&anchor_id=not-a-uuid',
    'mode=around&anchor_id=',
    'mode=latest&membership_epoch=short',
    'mode=latest&membership_epoch=0123456789ABCDEF0123456789ABCDEF',
    'mode=latest&membership_epoch=zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
  ];
  for(const qs of invalid){
    assert.throws(()=>parseWindowQuery(qs),err=>err.status===400,`Expected 400 for "${qs}"`);
  }
});

test('unit: sliceAroundAnchor and buildWindowResponse enforce centering, backfill, ordering, dedupe and watermark invariants',()=>{
  const mk=seq=>({seq,id:`00000000-0000-4000-8000-${String(seq).padStart(12,'0')}`,room_id:'general'});
  // Middle anchor with plenty on both sides (limit=5 -> 2 before, anchor, 2 after).
  const mid=sliceAroundAnchor([mk(9),mk(8),mk(7),mk(6),mk(5)],mk(10),[mk(11),mk(12),mk(13),mk(14),mk(15)],5);
  assert.deepEqual(mid.rows.map(r=>r.seq),[8,9,10,11,12]);
  assert.equal(mid.hasOlder,true);assert.equal(mid.hasNewer,true);

  // Near start (only 1 before -> backfill 3 after to reach limit=5).
  const start=sliceAroundAnchor([mk(1)],mk(2),[mk(3),mk(4),mk(5),mk(6),mk(7)],5);
  assert.deepEqual(start.rows.map(r=>r.seq),[1,2,3,4,5]);
  assert.equal(start.hasOlder,false);assert.equal(start.hasNewer,true);

  // Near end (only 1 after -> backfill 3 before to reach limit=5).
  const end=sliceAroundAnchor([mk(9),mk(8),mk(7),mk(6),mk(5)],mk(10),[mk(11)],5);
  assert.deepEqual(end.rows.map(r=>r.seq),[7,8,9,10,11]);
  assert.equal(end.hasOlder,true);assert.equal(end.hasNewer,false);

  // limit=1 returns only anchor, still accurately reports hasOlder/hasNewer.
  const single=sliceAroundAnchor([mk(9)],mk(10),[mk(11)],1);
  assert.deepEqual(single.rows.map(r=>r.seq),[10]);
  assert.equal(single.hasOlder,true);assert.equal(single.hasNewer,true);

  const epoch='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  // Fail-closed invariant checks on buildWindowResponse.
  assert.throws(()=>buildWindowResponse({
    roomId:'general',mode:'latest',positionedBy:'latest',limit:2,membershipEpoch:epoch,
    messages:[mk(1),mk(2),mk(3)],hasOlder:false,hasNewer:false,eventWatermark:3,eventCursorEligible:true
  }),{status:500});
  assert.throws(()=>buildWindowResponse({
    roomId:'general',mode:'latest',positionedBy:'latest',limit:5,membershipEpoch:epoch,
    messages:[mk(2),mk(1)],hasOlder:false,hasNewer:false,eventWatermark:2,eventCursorEligible:true
  }),{status:500});
  assert.throws(()=>buildWindowResponse({
    roomId:'general',mode:'latest',positionedBy:'latest',limit:5,membershipEpoch:epoch,
    messages:[mk(1),{...mk(2),room_id:'other'}],hasOlder:false,hasNewer:false,eventWatermark:2,eventCursorEligible:true
  }),{status:500});
  assert.throws(()=>buildWindowResponse({
    roomId:'general',mode:'latest',positionedBy:'latest',limit:5,membershipEpoch:epoch,
    messages:[mk(1)],hasOlder:false,hasNewer:false,eventWatermark:null,eventCursorEligible:true
  }),{status:500});
  assert.throws(()=>buildWindowResponse({
    roomId:'general',mode:'before',positionedBy:'before',limit:5,membershipEpoch:epoch,
    messages:[mk(1)],hasOlder:false,hasNewer:true,eventWatermark:5,eventCursorEligible:false
  }),{status:500});
  assert.throws(()=>buildWindowResponse({
    roomId:'general',mode:'around',positionedBy:'around',limit:5,membershipEpoch:epoch,
    messages:[mk(1)],hasOlder:false,hasNewer:false,eventWatermark:null,eventCursorEligible:true
  }),{status:500});
});

test('SQLite local server: empty room, auth, method restrictions, 100/1k/10k fixtures, pagination, around, first_unread and index usage',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-window-scale-'));
  const dbPath=join(dir,'scale.sqlite');
  let svc;
  try{
    svc=createDice({database:dbPath});
    const base=await svc.start();
    const call=makeLocalClient(svc,base);
    const login=async user=>(await call('/api/dev/login',{method:'POST',data:{user}})).data.token;
    const minh=await login('minh');
    const jiwon=await login('jiwon');

    // Auth, method, host/origin checks
    assert.equal((await call('/api/rooms/general/messages/window')).status,401);
    assert.equal((await call('/api/rooms/general/messages/window',{method:'POST',token:minh,data:{}})).status,405);
    assert.equal((await call('/api/rooms/general/messages/window',{method:'DELETE',token:minh})).status,405);
    assert.equal((await call('/api/rooms/general/messages/window',{token:minh,origin:'https://evil.example'})).status,403);
    assert.equal((await call('/api/rooms/general/messages/window',{token:minh,customHost:'evil.example:80'})).status,403);

    // Empty room semantics
    const emptyLatest=await call('/api/rooms/general/messages/window',{token:minh});
    assert.equal(emptyLatest.status,200);
    assert.equal(emptyLatest.headers['cache-control'],'no-store');
    assert.deepEqual(emptyLatest.data.messages,[]);
    assert.deepEqual(emptyLatest.data.bounds,{oldest_seq:null,newest_seq:null,count:0});
    assert.equal(emptyLatest.data.has_older,false);
    assert.equal(emptyLatest.data.has_newer,false);
    assert.equal(emptyLatest.data.event_watermark,0);
    assert.equal(emptyLatest.data.event_cursor_eligible,true);
    assert.equal(emptyLatest.data.max_limit,MAX_WINDOW_LIMIT);

    const emptyUnread=await call('/api/rooms/general/messages/window?mode=first_unread',{token:jiwon});
    assert.equal(emptyUnread.status,200);
    assert.equal(emptyUnread.data.positioned_by,'latest_fallback');
    assert.deepEqual(emptyUnread.data.first_unread,{last_read:0,seq:null,id:null});
    assert.equal(emptyUnread.data.event_watermark,0);
    assert.equal(emptyUnread.data.event_cursor_eligible,true);

    assert.equal((await call('/api/rooms/general/messages/window?mode=before&anchor_seq=1',{token:minh})).status,404);
    assert.equal((await call('/api/rooms/general/messages/window?mode=after&anchor_seq=1',{token:minh})).status,404);
    assert.equal((await call('/api/rooms/general/messages/window?mode=around&anchor_seq=1',{token:minh})).status,404);

    // 100 / 1,000 / 10,000 synthetic fixtures (single room scaled cumulatively: 100 -> 1,000 -> 10,000)
    const milestones=[
      {add:100,total:100,legacyEventsCalls:1},
      {add:900,total:1000,legacyEventsCalls:10},
      {add:9000,total:10000,legacyEventsCalls:100}
    ];
    let allIds=[];
    for(const {add,total,legacyEventsCalls} of milestones){
      allIds=allIds.concat(seedMessagesBulk(dbPath,'general',add));

      // Verify single-call initial latest window (<=100) vs legacy /events?after=0 call count.
      const latest50=await call('/api/rooms/general/messages/window?mode=latest&limit=50',{token:jiwon});
      assert.equal(latest50.status,200);
      assert.equal(latest50.data.messages.length,50);
      assert.equal(latest50.data.bounds.oldest_seq,total-49);
      assert.equal(latest50.data.bounds.newest_seq,total);
      assert.equal(latest50.data.has_older,true);
      assert.equal(latest50.data.has_newer,false);
      assert.equal(latest50.data.event_watermark,total);
      assert.equal(latest50.data.event_cursor_eligible,true);

      const latest100=await call('/api/rooms/general/messages/window?mode=latest&limit=100',{token:jiwon});
      assert.equal(latest100.status,200);
      assert.equal(latest100.data.messages.length,100);
      assert.equal(latest100.data.bounds.oldest_seq,total-99);
      assert.equal(latest100.data.bounds.newest_seq,total);
      assert.equal(latest100.data.has_older,total>100);
      assert.equal(latest100.data.has_newer,false);

      // Exceeding max limit is rejected with 400.
      assert.equal((await call('/api/rooms/general/messages/window?mode=latest&limit=101',{token:jiwon})).status,400);

      // Bounded around middle anchor (by seq and by id).
      const midSeq=Math.floor(total/2);
      const midId=allIds[midSeq-1];
      const aroundBySeq=await call(`/api/rooms/general/messages/window?mode=around&anchor_seq=${midSeq}&limit=21`,{token:jiwon});
      const aroundById=await call(`/api/rooms/general/messages/window?mode=around&anchor_id=${midId}&limit=21`,{token:jiwon});
      assert.equal(aroundBySeq.status,200);
      assert.deepEqual(aroundBySeq.data,aroundById.data);
      assert.equal(aroundBySeq.data.messages.length,21);
      assert.equal(aroundBySeq.data.bounds.oldest_seq,midSeq-10);
      assert.equal(aroundBySeq.data.bounds.newest_seq,midSeq+10);
      assert.equal(aroundBySeq.data.has_older,true);
      assert.equal(aroundBySeq.data.has_newer,true);
      assert.equal(aroundBySeq.data.event_watermark,null);
      assert.equal(aroundBySeq.data.event_cursor_eligible,false);

      // Bounded before + after stepping from midSeq without gaps or duplicates.
      const prevPage=await call(`/api/rooms/general/messages/window?mode=before&anchor_seq=${aroundBySeq.data.bounds.oldest_seq}&limit=25`,{token:jiwon});
      assert.equal(prevPage.status,200);
      assert.equal(prevPage.data.bounds.newest_seq,aroundBySeq.data.bounds.oldest_seq-1);
      assert.equal(prevPage.data.messages.length,25);
      assert.equal(prevPage.data.event_watermark,null);
      assert.equal(prevPage.data.event_cursor_eligible,false);

      const nextPage=await call(`/api/rooms/general/messages/window?mode=after&anchor_seq=${aroundBySeq.data.bounds.newest_seq}&limit=25`,{token:jiwon});
      assert.equal(nextPage.status,200);
      assert.equal(nextPage.data.bounds.oldest_seq,aroundBySeq.data.bounds.newest_seq+1);
      assert.equal(nextPage.data.messages.length,25);
      assert.equal(nextPage.data.event_watermark,null);
      assert.equal(nextPage.data.event_cursor_eligible,false);

      // Verify full backward walk across the 100-message room with zero duplicates or gaps.
      if(total===100){
        const seen=[];
        let page=await call('/api/rooms/general/messages/window?mode=latest&limit=30',{token:minh});
        seen.unshift(...page.data.messages.map(m=>m.seq));
        while(page.data.has_older){
          page=await call(`/api/rooms/general/messages/window?mode=before&anchor_seq=${page.data.bounds.oldest_seq}&limit=30`,{token:minh});
          assert.equal(page.status,200);
          assert.equal(page.data.event_watermark,null);
          assert.equal(page.data.event_cursor_eligible,false);
          seen.unshift(...page.data.messages.map(m=>m.seq));
        }
        assert.equal(seen.length,100);
        assert.deepEqual(seen,Array.from({length:100},(_,i)=>i+1));
      }

      // Measure actual legacy /events?after=0 call count at 100, 1,000, and 10,000!
      let evCursor=0,evCalls=0,evTotal=0;
      let evRes;
      do{
        evRes=await call(`/api/rooms/general/events?after=${evCursor}`,{token:jiwon});
        assert.equal(evRes.status,200);
        assert.deepEqual(Object.keys(evRes.data).sort(),['events','more','next']);
        evCalls++;
        evTotal+=evRes.data.events.length;
        evCursor=evRes.data.next;
      }while(evRes.data.more);
      assert.equal(evCalls,legacyEventsCalls);
      assert.equal(evTotal,total);
    }

    // first_unread positioning at 10,000 messages: mark read at 5000 -> first unread for jiwon is 5001 (minh's odd seq).
    assert.equal((await call('/api/rooms/general/read',{method:'POST',token:jiwon,data:{seq:5000}})).status,200);
    const fu=await call('/api/rooms/general/messages/window?mode=first_unread&limit=21',{token:jiwon});
    assert.equal(fu.status,200);
    assert.equal(fu.data.positioned_by,'first_unread');
    assert.deepEqual(fu.data.first_unread,{last_read:5000,seq:5001,id:allIds[5000]});
    assert.equal(fu.data.bounds.oldest_seq,4991);
    assert.equal(fu.data.bounds.newest_seq,5011);
    assert.equal(fu.data.has_older,true);
    assert.equal(fu.data.has_newer,true);
    assert.equal(fu.data.event_watermark,10000);
    assert.equal(fu.data.event_cursor_eligible,true);

    // Empty boundaries: before oldest seq=1 and after newest seq=10000
    const beforeOldest=await call('/api/rooms/general/messages/window?mode=before&anchor_seq=1&limit=20',{token:jiwon});
    assert.equal(beforeOldest.status,200);
    assert.deepEqual(beforeOldest.data.messages,[]);
    assert.deepEqual(beforeOldest.data.bounds,{oldest_seq:null,newest_seq:null,count:0});
    assert.equal(beforeOldest.data.has_older,false);
    assert.equal(beforeOldest.data.has_newer,true);
    assert.equal(beforeOldest.data.event_watermark,null);
    assert.equal(beforeOldest.data.event_cursor_eligible,false);

    const afterNewest=await call('/api/rooms/general/messages/window?mode=after&anchor_seq=10000&limit=20',{token:jiwon});
    assert.equal(afterNewest.status,200);
    assert.deepEqual(afterNewest.data.messages,[]);
    assert.deepEqual(afterNewest.data.bounds,{oldest_seq:null,newest_seq:null,count:0});
    assert.equal(afterNewest.data.has_older,true);
    assert.equal(afterNewest.data.has_newer,false);
    assert.equal(afterNewest.data.event_watermark,null);
    assert.equal(afterNewest.data.event_cursor_eligible,false);

    // Mark read at 10000 -> fallback to latest.
    assert.equal((await call('/api/rooms/general/read',{method:'POST',token:jiwon,data:{seq:10000}})).status,200);
    const fuCaughtUp=await call('/api/rooms/general/messages/window?mode=first_unread&limit=20',{token:jiwon});
    assert.equal(fuCaughtUp.status,200);
    assert.equal(fuCaughtUp.data.positioned_by,'latest_fallback');
    assert.deepEqual(fuCaughtUp.data.first_unread,{last_read:10000,seq:null,id:null});
    assert.equal(fuCaughtUp.data.bounds.oldest_seq,9981);
    assert.equal(fuCaughtUp.data.bounds.newest_seq,10000);
    assert.equal(fuCaughtUp.data.has_newer,false);
    assert.equal(fuCaughtUp.data.event_watermark,10000);
    assert.equal(fuCaughtUp.data.event_cursor_eligible,true);

    // Hidden + self + recalled messages after last_read MUST fall back to latest_fallback!
    const selfMsg=(await call('/api/rooms/general/messages',{method:'POST',token:jiwon,data:{client_id:randomUUID(),text:'Self sent after read'}})).data.message;
    const hideCandidate=(await call('/api/rooms/general/messages',{method:'POST',token:minh,data:{client_id:randomUUID(),text:'Hidden by jiwon after read'}})).data.message;
    const recallCandidate=(await call('/api/rooms/general/messages',{method:'POST',token:minh,data:{client_id:randomUUID(),text:'Recalled after read'}})).data.message;
    assert.equal((await call(`/api/rooms/general/messages/${hideCandidate.id}/hide`,{method:'POST',token:jiwon,data:{}})).status,200);
    assert.equal((await call(`/api/rooms/general/messages/${recallCandidate.id}/recall`,{method:'POST',token:minh,data:{}})).status,200);
    const fuAllSuppressed=await call('/api/rooms/general/messages/window?mode=first_unread&limit=10',{token:jiwon});
    assert.equal(fuAllSuppressed.status,200);
    assert.equal(fuAllSuppressed.data.positioned_by,'latest_fallback');
    assert.deepEqual(fuAllSuppressed.data.first_unread,{last_read:10000,seq:null,id:null});
    assert.equal(fuAllSuppressed.data.has_newer,false);
    assert.equal(fuAllSuppressed.data.bounds.newest_seq,recallCandidate.seq);
    assert.ok(fuAllSuppressed.data.messages.some(m=>m.id===selfMsg.id));
    assert.equal(fuAllSuppressed.data.event_cursor_eligible,true);
    assert.ok(fuAllSuppressed.data.event_watermark>=10003);

    // Verify SQLite uses existing indexes (no schema migration, no table scans).
    const inspect=new DatabaseSync(dbPath);
    try{
      const planWindow=inspect.prepare('EXPLAIN QUERY PLAN SELECT m.seq FROM messages m WHERE m.room_id=? AND m.seq<? ORDER BY m.seq DESC LIMIT 50').all('general',5000);
      assert.ok(planWindow.some(r=>String(r.detail).includes('messages_room_seq')));
      const planWm=inspect.prepare('EXPLAIN QUERY PLAN SELECT COALESCE(MAX(event_seq),0) FROM room_events WHERE room_id=?').all('general');
      assert.ok(planWm.some(r=>String(r.detail).includes('room_events_room_seq')));
    }finally{inspect.close();}
  }finally{
    if(svc)await svc.close();
    await rm(dir,{recursive:true,force:true});
  }
});

test('SQLite local server: canonical projections, cross-room denied/no oracle, hidden/recalled, asymmetric visibility, revoke/rejoin, concurrent handoff, fail-closed watermark, legacy unchanged',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-window-sec-'));
  const dbPath=join(dir,'sec.sqlite');
  let svc;
  try{
    svc=createDice({database:dbPath});
    const base=await svc.start();
    const call=makeLocalClient(svc,base);
    const login=async user=>(await call('/api/dev/login',{method:'POST',data:{user}})).data.token;
    const minh=await login('minh');
    const jiwon=await login('jiwon');
    const epochOf=async(token,room='general')=>(await call('/api/rooms',{token})).data.rooms.find(r=>r.id===room).membership_epoch;

    // Seed private room message (outsider must never access or probe via anchor oracle).
    const privMsg=(await call('/api/rooms/private-minh/messages',{
      method:'POST',token:minh,data:{client_id:randomUUID(),text:'Private secret'}
    })).data.message;

    // Cross-room membership denial
    assert.equal((await call('/api/rooms/private-minh/messages/window',{token:jiwon})).status,403);

    // Rich messages in general: attachment + mention + format, partial quote, edit, hide, recall.
    const fileBytes=Buffer.from('SYNTHETIC attachment payload');
    const m1=(await call('/api/rooms/general/messages',{
      method:'POST',token:minh,data:{
        client_id:randomUUID(),
        text:'Hello @Jiwon bold',
        mentions:['jiwon'],
        mention_spans:[{user_id:'jiwon',start:6,end:12,label:'@Jiwon'}],
        format:[{style:'bold',start:13,end:17}],
        attachments:[{filename:'note.txt',data:fileBytes.toString('base64')}]
      }
    })).data.message;
    const m2=(await call('/api/rooms/general/messages',{
      method:'POST',token:jiwon,data:{
        client_id:randomUUID(),
        text:'Quoting part',
        reply_to:m1.id,
        reply_range:{start:6,end:12,revision:0}
      }
    })).data.message;
    const m3=(await call('/api/rooms/general/messages',{
      method:'POST',token:minh,data:{client_id:randomUUID(),text:'Will be hidden by minh'}
    })).data.message;
    const m4=(await call('/api/rooms/general/messages',{
      method:'POST',token:minh,data:{client_id:randomUUID(),text:'Will be recalled'}
    })).data.message;
    const m5=(await call('/api/rooms/general/messages',{
      method:'POST',token:jiwon,data:{client_id:randomUUID(),text:'Trailing visible'}
    })).data.message;

    // Cross-room anchor oracle check: other-room id/seq returns identical 404 as nonexistent id/seq.
    for(const mode of ['around','before','after']){
      const byCrossId=await call(`/api/rooms/general/messages/window?mode=${mode}&anchor_id=${privMsg.id}`,{token:minh});
      const byMissingId=await call(`/api/rooms/general/messages/window?mode=${mode}&anchor_id=${randomUUID()}`,{token:minh});
      assert.equal(byCrossId.status,404);
      assert.deepEqual(byCrossId.data,byMissingId.data);

      const byCrossSeq=await call(`/api/rooms/general/messages/window?mode=${mode}&anchor_seq=${privMsg.seq}`,{token:minh});
      const byMissingSeq=await call(`/api/rooms/general/messages/window?mode=${mode}&anchor_seq=999999`,{token:minh});
      assert.equal(byCrossSeq.status,404);
      assert.deepEqual(byCrossSeq.data,byMissingSeq.data);
    }

    // Edit m1 (invalidates m2's stale partial quote), edit+hide m3 for minh only, edit+recall m4,
    // and add a reply to m3 + a forwarded message to verify full canonical projection parity.
    assert.equal((await call(`/api/rooms/general/messages/${m1.id}/edit`,{
      method:'POST',token:minh,data:{edit_id:randomUUID(),expected_revision:0,text:'Edited @Jiwon text'}
    })).status,200);
    assert.equal((await call(`/api/rooms/general/messages/${m3.id}/edit`,{
      method:'POST',token:minh,data:{edit_id:randomUUID(),expected_revision:0,text:'Edited before hide'}
    })).status,200);
    const replyToM3=(await call('/api/rooms/general/messages',{
      method:'POST',token:jiwon,data:{client_id:randomUUID(),text:'Replying to m3',reply_to:m3.id}
    })).data.message;
    assert.equal((await call(`/api/rooms/general/messages/${m4.id}/edit`,{
      method:'POST',token:minh,data:{edit_id:randomUUID(),expected_revision:0,text:'Edited before recall'}
    })).status,200);
    assert.equal((await call('/api/rooms/general/forward',{
      method:'POST',token:jiwon,data:{
        operation_id:randomUUID(),ids:[m5.id],revisions:[0],destinations:['general'],kind:'individual',comment:''
      }
    })).status,201);
    assert.equal((await call(`/api/rooms/general/messages/${m3.id}/hide`,{method:'POST',token:minh,data:{}})).status,200);
    assert.equal((await call(`/api/rooms/general/messages/${m4.id}/recall`,{method:'POST',token:minh,data:{}})).status,200);

    // Canonical projection parity with legacy /messages (history) for BOTH actors!
    for(const [label,tok] of [['minh',minh],['jiwon',jiwon]]){
      const hist=await call('/api/rooms/general/messages?after=0',{token:tok});
      const win=await call('/api/rooms/general/messages/window?mode=latest&limit=50',{token:tok});
      assert.equal(hist.status,200);
      assert.equal(win.status,200);
      assert.deepEqual(win.data.messages,hist.data.messages,`Canonical projection mismatch for ${label}`);
    }

    // Asymmetric visibility checks on m3 (edited+hidden), replyToM3 quote redaction, forwarded card, & recall on m4 (edited+recalled):
    const winMinh=await call('/api/rooms/general/messages/window?mode=latest&limit=50',{token:minh});
    const winJiwon=await call('/api/rooms/general/messages/window?mode=latest&limit=50',{token:jiwon});
    const m3Minh=winMinh.data.messages.find(m=>m.id===m3.id);
    const m3Jiwon=winJiwon.data.messages.find(m=>m.id===m3.id);
    assert.equal(m3Minh.hidden,true);assert.equal(m3Minh.text,'');assert.equal(m3Minh.revision,1);
    assert.equal(m3Jiwon.hidden,false);assert.equal(m3Jiwon.text,'Edited before hide');assert.equal(m3Jiwon.revision,1);
    // Reply to m3: quote scrubbed for minh (who hid m3), visible for jiwon!
    const repMinh=winMinh.data.messages.find(m=>m.id===replyToM3.id);
    const repJiwon=winJiwon.data.messages.find(m=>m.id===replyToM3.id);
    assert.equal(repMinh.reply_text,null);assert.equal(repMinh.reply_sender,null);
    assert.equal(repJiwon.reply_text,'Edited before hide');assert.equal(repJiwon.reply_sender,'Minh');
    // Forwarded card preserved identically
    const fwdMsg=winJiwon.data.messages.find(m=>m.forwarded?.kind==='individual');
    assert.ok(fwdMsg);assert.equal(fwdMsg.forwarded.items[0].text,'Trailing visible');
    const m4Jiwon=winJiwon.data.messages.find(m=>m.id===m4.id);
    assert.equal(m4Jiwon.recalled,true);assert.equal(m4Jiwon.text,'Message recalled');assert.equal(m4Jiwon.revision,1);
    const m2Jiwon=winJiwon.data.messages.find(m=>m.id===m2.id);
    assert.equal(m2Jiwon.reply_partial,true);assert.equal(m2Jiwon.reply_range,null);assert.equal(m2Jiwon.reply_text,null);
    const m1Jiwon=winJiwon.data.messages.find(m=>m.id===m1.id);
    assert.equal(m1Jiwon.revision,1);assert.equal(m1Jiwon.attachments[0].sha256,hash(fileBytes));

    // around on actor-hidden m3: 409 for minh, 200 for jiwon!
    assert.equal((await call(`/api/rooms/general/messages/window?mode=around&anchor_id=${m3.id}`,{token:minh})).status,409);
    const jiwonAroundM3=await call(`/api/rooms/general/messages/window?mode=around&anchor_id=${m3.id}&limit=3`,{token:jiwon});
    assert.equal(jiwonAroundM3.status,200);
    assert.deepEqual(jiwonAroundM3.data.messages.map(m=>m.id),[m2.id,m3.id,m4.id]);

    // around on recalled m4: 409 for BOTH actors!
    assert.equal((await call(`/api/rooms/general/messages/window?mode=around&anchor_id=${m4.id}`,{token:minh})).status,409);
    assert.equal((await call(`/api/rooms/general/messages/window?mode=around&anchor_id=${m4.id}`,{token:jiwon})).status,409);

    // Pagination before/after across hidden/recalled boundary rows MUST NOT stall and MUST NOT leak anchor.
    const beforeHidden=await call(`/api/rooms/general/messages/window?mode=before&anchor_seq=${m3.seq}&limit=10`,{token:minh});
    assert.equal(beforeHidden.status,200);
    assert.deepEqual(beforeHidden.data.messages.map(m=>m.id),[m1.id,m2.id]);
    const afterRecalled=await call(`/api/rooms/general/messages/window?mode=after&anchor_seq=${m4.seq}&limit=10`,{token:jiwon});
    assert.equal(afterRecalled.status,200);
    assert.deepEqual(afterRecalled.data.messages.map(m=>m.id),[m5.id,replyToM3.id,fwdMsg.id]);

    // Asymmetric first_unread: jiwon hides m1, marks read=0 -> jiwon's first_unread skips hidden m1 and positions on m3!
    // minh marks read=m2.seq -> minh's first_unread skips own/hidden m3 and own/recalled m4 and positions on m5!
    assert.equal((await call(`/api/rooms/general/messages/${m1.id}/hide`,{method:'POST',token:jiwon,data:{}})).status,200);
    const fuJiwon=await call('/api/rooms/general/messages/window?mode=first_unread&limit=10',{token:jiwon});
    assert.equal(fuJiwon.data.positioned_by,'first_unread');
    assert.equal(fuJiwon.data.first_unread.seq,m3.seq);
    assert.equal((await call('/api/rooms/general/read',{method:'POST',token:minh,data:{seq:m2.seq}})).status,200);
    const fuMinh=await call('/api/rooms/general/messages/window?mode=first_unread&limit=10',{token:minh});
    assert.equal(fuMinh.data.positioned_by,'first_unread');
    assert.equal(fuMinh.data.first_unread.seq,m5.seq);

    // Membership revoke / rejoin + membership_epoch validation!
    const oldEpoch=await epochOf(jiwon,'general');
    assert.equal((await call(`/api/rooms/general/messages/window?membership_epoch=${oldEpoch}`,{token:jiwon})).status,200);
    // Remove jiwon from general
    assert.equal((await call('/api/rooms/general/management',{
      method:'POST',token:minh,data:{action:'remove',user_id:'jiwon'}
    })).status,200);
    assert.equal((await call('/api/rooms/general/messages/window',{token:jiwon})).status,403);
    assert.equal((await call(`/api/rooms/general/messages/window?membership_epoch=${oldEpoch}`,{token:jiwon})).status,403);
    // Re-add jiwon -> gets fresh epoch
    assert.equal((await call('/api/rooms/general/management',{
      method:'POST',token:minh,data:{action:'add',members:['jiwon']}
    })).status,200);
    const freshEpoch=await epochOf(jiwon,'general');
    assert.notEqual(freshEpoch,oldEpoch);
    assert.equal((await call(`/api/rooms/general/messages/window?membership_epoch=${oldEpoch}`,{token:jiwon})).status,403);
    const withFresh=await call(`/api/rooms/general/messages/window?membership_epoch=${freshEpoch}`,{token:jiwon});
    assert.equal(withFresh.status,200);
    assert.equal(withFresh.data.membership_epoch,freshEpoch);

    // Concurrent send/edit/recall window -> events handoff:
    const snap=await call('/api/rooms/general/messages/window?mode=latest&limit=3',{token:jiwon});
    assert.equal(snap.status,200);
    const watermark=snap.data.event_watermark;
    assert.equal(snap.data.event_cursor_eligible,true);
    const map=new Map(snap.data.messages.map(m=>[m.id,m]));

    // Interleave older-page retrieval (must not touch client event cursor) with concurrent sends, edits, and recall!
    const [older,s1,s2,e1,r1]=await Promise.all([
      call(`/api/rooms/general/messages/window?mode=before&anchor_seq=${snap.data.bounds.oldest_seq}&limit=5`,{token:jiwon}),
      call('/api/rooms/general/messages',{method:'POST',token:minh,data:{client_id:randomUUID(),text:'Post-snap 1'}}),
      call('/api/rooms/general/messages',{method:'POST',token:jiwon,data:{client_id:randomUUID(),text:'Post-snap 2'}}),
      call(`/api/rooms/general/messages/${m5.id}/edit`,{method:'POST',token:jiwon,data:{edit_id:randomUUID(),expected_revision:0,text:'Post-snap edited m5'}}),
      call(`/api/rooms/general/messages/${m3.id}/recall`,{method:'POST',token:minh,data:{}})
    ]);
    assert.equal(older.status,200);
    assert.equal(older.data.event_watermark,null);
    assert.equal(older.data.event_cursor_eligible,false);
    assert.equal(s1.status,201);assert.equal(s2.status,201);assert.equal(e1.status,200);assert.equal(r1.status,200);

    // Apply /events?after=watermark -> MUST capture s1, s2, and edited m5 with zero gaps!
    const evAfter=await call(`/api/rooms/general/events?after=${watermark}`,{token:jiwon});
    assert.equal(evAfter.status,200);
    for(const ev of evAfter.data.events)map.set(ev.message.id,ev.message);
    assert.equal(map.get(s1.data.message.id)?.text,'Post-snap 1');
    assert.equal(map.get(s2.data.message.id)?.text,'Post-snap 2');
    assert.equal(map.get(m5.id)?.text,'Post-snap edited m5');
    assert.equal(map.get(m5.id)?.revision,1);
    // And /social reflects the post-snapshot recall of m3!
    const soc=await call('/api/rooms/general/social',{token:jiwon});
    assert.ok(soc.data.recalled.includes(m3.id));

    // Fail-closed watermark consistency check: delete a room_events row for an existing message -> MUST return 500.
    const tamper=new DatabaseSync(dbPath);
    try{
      tamper.prepare('DELETE FROM room_events WHERE message_id=?').run(s2.data.message.id);
    }finally{tamper.close();}
    const failClosed=await call('/api/rooms/general/messages/window?mode=latest&limit=5',{token:jiwon});
    assert.equal(failClosed.status,500);
  }finally{
    if(svc)await svc.close();
    await rm(dir,{recursive:true,force:true});
  }
});

// Lightweight SQLite-backed PostgreSQL contract pool for testing createPostgresMessages +
// createCoreRoutes symmetrically without requiring a live PostgreSQL socket.
function createPgCoreContractPool(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE dice_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE employee_profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),department_id TEXT,job_title TEXT NOT NULL DEFAULT '',role TEXT NOT NULL DEFAULT 'member',enabled INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE rooms(id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL DEFAULT 'group',created_by TEXT REFERENCES users(id));
    CREATE TABLE members(room_id TEXT REFERENCES rooms(id),user_id TEXT REFERENCES users(id),PRIMARY KEY(room_id,user_id));
    CREATE TABLE member_epochs(room_id TEXT NOT NULL,user_id TEXT NOT NULL,epoch TEXT NOT NULL,PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id) ON DELETE CASCADE);
    CREATE TRIGGER dice_member_epoch AFTER INSERT ON members BEGIN
      INSERT INTO member_epochs VALUES(NEW.room_id,NEW.user_id,lower(hex(randomblob(16))));
    END;
    CREATE TABLE messages(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE NOT NULL,room_id TEXT NOT NULL REFERENCES rooms(id),sender_id TEXT NOT NULL REFERENCES users(id),client_id TEXT NOT NULL,text TEXT NOT NULL,created_at TEXT NOT NULL,reply_to TEXT REFERENCES messages(id),UNIQUE(sender_id,client_id));
    CREATE TABLE message_edits(message_id TEXT NOT NULL REFERENCES messages(id),revision INTEGER NOT NULL,edit_id TEXT NOT NULL,text TEXT NOT NULL,edited_at TEXT NOT NULL,PRIMARY KEY(message_id,revision),UNIQUE(message_id,edit_id));
    CREATE TABLE message_reply_quotes(message_id TEXT PRIMARY KEY REFERENCES messages(id),start INTEGER NOT NULL,end INTEGER NOT NULL,revision INTEGER NOT NULL);
    CREATE TABLE message_visibility(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(message_id,user_id));
    CREATE TABLE message_recalls(message_id TEXT PRIMARY KEY REFERENCES messages(id),recalled_at TEXT NOT NULL);
    CREATE TABLE message_mentions(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(message_id,user_id));
    CREATE TABLE message_mention_spans(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),start INTEGER NOT NULL,end INTEGER NOT NULL,label TEXT NOT NULL,PRIMARY KEY(message_id,start,end));
    CREATE TABLE message_formats(message_id TEXT PRIMARY KEY REFERENCES messages(id),ranges TEXT NOT NULL);
    CREATE TABLE message_attachments(message_id TEXT PRIMARY KEY REFERENCES messages(id),filename TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,sha256 TEXT NOT NULL,content BLOB NOT NULL);
    CREATE TABLE attachment_parts(message_id TEXT NOT NULL REFERENCES messages(id),part INTEGER NOT NULL,filename TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,sha256 TEXT NOT NULL,content BLOB NOT NULL,PRIMARY KEY(message_id,part));
    CREATE TABLE attachment_inventory(message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,expected_json TEXT NOT NULL,provenance TEXT NOT NULL);
    CREATE TABLE forwarded_messages(message_id TEXT PRIMARY KEY REFERENCES messages(id),kind TEXT NOT NULL,items TEXT NOT NULL);
    CREATE TABLE room_events(event_seq INTEGER PRIMARY KEY AUTOINCREMENT,room_id TEXT NOT NULL REFERENCES rooms(id),message_id TEXT NOT NULL REFERENCES messages(id),event_type TEXT NOT NULL,created_at TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0,UNIQUE(message_id,revision));
    CREATE TABLE room_reads(room_id TEXT NOT NULL,user_id TEXT NOT NULL,last_seq INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(room_id,user_id));
    CREATE TABLE synced_drafts(room_id TEXT NOT NULL,user_id TEXT NOT NULL,version INTEGER NOT NULL,text TEXT NOT NULL,format_json TEXT NOT NULL,mentions_json TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(room_id,user_id));
    CREATE TABLE dice_core_stream(user_id TEXT PRIMARY KEY REFERENCES users(id),revision INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE group_roles(room_id TEXT NOT NULL,user_id TEXT NOT NULL,role TEXT NOT NULL,PRIMARY KEY(room_id,user_id));
    CREATE TABLE group_policies(room_id TEXT PRIMARY KEY REFERENCES rooms(id),manager_invites_only INTEGER NOT NULL DEFAULT 1,restrict_sharing INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE group_announcements(room_id TEXT PRIMARY KEY REFERENCES rooms(id),text TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE group_audit(seq INTEGER PRIMARY KEY AUTOINCREMENT,room_id TEXT NOT NULL,actor_id TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE org_messenger_policy(id INTEGER PRIMARY KEY,edit_window_minutes INTEGER,recall_window_minutes INTEGER,group_limit INTEGER NOT NULL DEFAULT 100);
    CREATE TABLE room_message_rules(room_id TEXT PRIMARY KEY,edit_window_minutes INTEGER,recall_window_minutes INTEGER);
    CREATE TABLE dice_presence(user_id TEXT PRIMARY KEY,expires_at INTEGER NOT NULL);
    CREATE TABLE dice_typing(room_id TEXT NOT NULL,user_id TEXT NOT NULL,expires_at INTEGER NOT NULL,PRIMARY KEY(room_id,user_id));
    INSERT INTO dice_meta VALUES('core_schema','18'),('core_epoch','test-epoch-1');
    INSERT INTO users VALUES('minh','Minh'),('jiwon','Jiwon');
    INSERT INTO employee_profiles(user_id,enabled) VALUES('minh',1),('jiwon',1);
    INSERT INTO rooms(id,name,kind,created_by) VALUES('general','General','group','minh'),('private-minh','Private','group','minh');
    INSERT INTO members VALUES('general','minh'),('general','jiwon'),('private-minh','minh');
  `);

  const lockLog=[];
  const roomLocks=new Map(); // simulates PG row-level FOR SHARE / FOR UPDATE lock exclusion on rooms(id)
  async function acquireRoomLock(room,mode,held){
    if(held.has(room))return;
    while(true){
      const cur=roomLocks.get(room)??{mode:null,count:0,waiters:[]};
      const compatible=cur.count===0||(cur.mode==='SHARE'&&mode==='SHARE'&&cur.waiters.length===0);
      if(compatible){
        cur.mode=mode;cur.count++;roomLocks.set(room,cur);held.set(room,mode);
        lockLog.push({room,mode});
        return;
      }
      await new Promise(resolve=>{cur.waiters.push(resolve);roomLocks.set(room,cur);});
    }
  }
  function releaseRoomLocks(held){
    for(const [room] of held){
      const cur=roomLocks.get(room);
      if(!cur)continue;
      cur.count--;
      if(cur.count===0){
        cur.mode=null;
        const waiters=cur.waiters.splice(0);
        for(const w of waiters)w();
      }
    }
    held.clear();
  }

  let beforeLockHook=null;
  function translateSql(sql,args){
    let out=sql;
    out=out.replace(/\s+FOR\s+(UPDATE|SHARE|NO KEY UPDATE)(\s+OF\s+[a-z0-9_,\s]+)?/gi,'');
    out=out.replace(/COLLATE\s+"C"/gi,'');
    out=out.replace(/::(?:text\[\]|jsonb|int)/gi,'');
    out=out.replace(/\bGREATEST\(/gi,'MAX(');
    // Handle `col = ANY($n)` where arg is a JS array by expanding placeholders.
    const flatArgs=[];
    let result='';
    let i=0;
    while(i<out.length){
      const anyMatch=out.slice(i).match(/^=\s*ANY\(\$(\d+)\)/i);
      if(anyMatch){
        const idx=Number(anyMatch[1])-1;
        const arr=Array.isArray(args[idx])?args[idx]:[];
        if(arr.length===0){
          result+=' IN (SELECT NULL WHERE 0)';
        }else{
          result+=' IN ('+arr.map(()=>{return '?';}).join(',')+')';
          for(const v of arr)flatArgs.push(v);
        }
        i+=anyMatch[0].length;
        continue;
      }
      const pMatch=out.slice(i).match(/^\$(\d+)/);
      if(pMatch){
        const idx=Number(pMatch[1])-1;
        flatArgs.push(args[idx]);
        result+='?';
        i+=pMatch[0].length;
        continue;
      }
      result+=out[i++];
    }
    return {sql:result,args:flatArgs};
  }

  function execQuery(sql,args=[]){
    if(sql.includes("to_regclass('dice_mail.chat_card_refs')"))return {rows:[{ok:false}],rowCount:1};
    if(sql.includes("to_regclass('member_epochs')"))return {rows:[{ok:true}],rowCount:1};
    if(sql.includes("to_regclass('dice_org_messenger_policy')")||sql.includes("to_regclass('dice_governance')"))return {rows:[{present:false}],rowCount:1};
    const {sql:q,args:a}=translateSql(sql,args);
    const stmt=db.prepare(q);
    if(stmt.columns().length){
      const rows=stmt.all(...a).map(r=>{
        const copy={...r};
        for(const b of ['hidden','recalled','quote_unavailable'])if(b in copy)copy[b]=Boolean(copy[b]);
        if('expected_json' in copy&&typeof copy.expected_json==='string')copy.expected_json=JSON.parse(copy.expected_json);
        return copy;
      });
      return {rows,rowCount:rows.length};
    }
    const info=stmt.run(...a);
    return {rows:[],rowCount:info.changes};
  }

  let txQueue=Promise.resolve();
  const pool={
    query:async(sql,args=[])=>execQuery(sql,args),
    connect:async()=>{
      const held=new Map();
      let inTx=false;
      return {
        async query(sql,args=[]){
          if(/^BEGIN\b/i.test(sql)){inTx=true;return {rows:[],rowCount:0};}
          if(/^COMMIT\b/i.test(sql)||/^ROLLBACK\b/i.test(sql)){
            inTx=false;releaseRoomLocks(held);return {rows:[],rowCount:0};
          }
          const lockMatch=sql.match(/SELECT\s+id\s+FROM\s+rooms\s+WHERE\s+id=\$1\s+FOR\s+(UPDATE|SHARE)/i);
          if(lockMatch&&inTx){
            if(beforeLockHook)await beforeLockHook({room:args[0],mode:lockMatch[1].toUpperCase()});
            await acquireRoomLock(args[0],lockMatch[1].toUpperCase(),held);
          }
          // Serialize SQLite access safely per statement.
          const run=txQueue.then(()=>execQuery(sql,args));
          txQueue=run.catch(()=>{});
          return run;
        },
        release(){releaseRoomLocks(held);}
      };
    }
  };
  return {db,pool,lockLog,setBeforeLockHook:fn=>{beforeLockHook=fn;}};
}

test('PostgreSQL window SQL on SQLite: room keys precede projection with 30k newer unrelated rows',t=>{
  const {db}=createPgCoreContractPool(t);
  db.exec(`
    CREATE INDEX messages_room_seq ON messages(room_id,seq);
    WITH RECURSIVE gen(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM gen WHERE n<40000)
    INSERT INTO messages(seq,id,room_id,sender_id,client_id,text,created_at)
    SELECT n,'id-'||n,CASE WHEN n<=10000 THEN 'general' ELSE 'private-minh' END,
      CASE WHEN n%2=1 THEN 'minh' ELSE 'jiwon' END,'client-'||n,'synthetic','2027-01-01' FROM gen;
  `);
  for(const [mode,args,start,step] of [
    ['latest',{3:51},10000,-1],
    ['before',{3:5000,4:51},4999,-1],
    ['after',{3:5000,4:51},5001,1]
  ]){
    const params={1:'jiwon',2:'general',...args};
    const plan=db.prepare('EXPLAIN QUERY PLAN '+windowSql[mode]).all(params);
    assert.ok(plan.some(r=>r.detail.includes('SEARCH k USING COVERING INDEX messages_room_seq')),JSON.stringify(plan));
    const rows=db.prepare(windowSql[mode]).all(params);
    assert.deepEqual(rows.map(r=>r.seq),Array.from({length:51},(_,i)=>start+i*step));
    assert.ok(rows.every(r=>r.room_id==='general'&&r.id==='id-'+r.seq));
  }
  const unread=db.prepare(windowSql.firstUnread);
  assert.equal(unread.get({1:'general',2:5000,3:'jiwon'}).seq,5001);
  assert.equal(unread.get({1:'general',2:10000,3:'jiwon'}),undefined);
});

test('PostgreSQL repository + createCoreRoutes: symmetric window behavior, locking discipline, concurrent send/edit/recall handoff, fail-closed watermark and legacy unchanged',async t=>{
  const {db,pool,lockLog,setBeforeLockHook}=createPgCoreContractPool(t);
  const core=createPostgresMessages(pool);
  const route=createCoreRoutes(core);

  async function callRoute(pathname,actor,{method='GET',data}={}){
    let status=200,payload=null;
    const url=new URL('http://127.0.0.1'+pathname);
    const req={headers:{}};
    const res={destroyed:false};
    const json=(_res,s,d)=>{status=s;payload=d;};
    const body=async()=>data;
    const identity={user:()=>actor,sessionInfo:()=>({expires_at:Date.now()+60000})};
    try{
      await route({req,res,url,actor,method,body,json,identity});
    }catch(e){
      status=e.status??500;
      payload={error:e.message};
    }
    return {status,data:payload};
  }

  const epochOf=(room,user)=>db.prepare('SELECT epoch FROM member_epochs WHERE room_id=? AND user_id=?').get(room,user).epoch;

  // Bulk seed 1,000 messages + room_events + attachment_inventory in PG contract DB.
  db.exec('BEGIN');
  const insMsg=db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES(?,?,?,?,?,?)');
  const insInv=db.prepare("INSERT INTO attachment_inventory VALUES(?,'[]','captured')");
  const insEv=db.prepare("INSERT INTO room_events(room_id,message_id,event_type,created_at,revision) VALUES(?,?,'message.created',?,0)");
  const seededIds=[];
  for(let i=1;i<=1000;i++){
    const id=randomUUID();
    const sender=i%2?'minh':'jiwon';
    const ts=new Date(Date.UTC(2027,0,1,0,0,0)+i*1000).toISOString();
    insMsg.run(id,'general',sender,randomUUID(),`PG SYNTHETIC ${i}`,ts);
    insInv.run(id);
    insEv.run('general',id,ts);
    seededIds.push(id);
  }
  const privId=randomUUID();
  insMsg.run(privId,'private-minh','minh',randomUUID(),'PG private secret','2027-01-01T00:00:00Z');
  insInv.run(privId);
  insEv.run('private-minh',privId,'2027-01-01T00:00:00Z');
  db.exec('COMMIT');

  // Verify 1k latest <=100, ordering, lock acquisition (FOR SHARE), and watermark.
  lockLog.length=0;
  const latest=await callRoute('/api/rooms/general/messages/window?mode=latest&limit=50','jiwon');
  assert.equal(latest.status,200,JSON.stringify(latest.data));
  assert.equal(latest.data.messages.length,50);
  assert.deepEqual(latest.data.messages.map(m=>m.id),seededIds.slice(-50));
  assert.equal(latest.data.bounds.oldest_seq,951);
  assert.equal(latest.data.bounds.newest_seq,1000);
  assert.equal(latest.data.has_older,true);
  assert.equal(latest.data.has_newer,false);
  assert.equal(latest.data.event_watermark,1000);
  assert.equal(latest.data.event_cursor_eligible,true);
  assert.deepEqual(lockLog,[{room:'general',mode:'SHARE'}]);

  // Method check & malformed parameter check
  assert.equal((await callRoute('/api/rooms/general/messages/window','jiwon',{method:'POST',data:{}})).status,405);
  assert.equal((await callRoute('/api/rooms/general/messages/window?limit=101','jiwon')).status,400);
  assert.equal((await callRoute('/api/rooms/general/messages/window?offset=10','jiwon')).status,400);

  // Cross-room denied & zero anchor oracle
  assert.equal((await callRoute('/api/rooms/private-minh/messages/window','jiwon')).status,403);
  const crossOracle=await callRoute(`/api/rooms/general/messages/window?mode=around&anchor_id=${privId}`,'minh');
  const missingOracle=await callRoute(`/api/rooms/general/messages/window?mode=around&anchor_id=${randomUUID()}`,'minh');
  assert.equal(crossOracle.status,404);
  assert.deepEqual(crossOracle.data,missingOracle.data);

  // Hidden / recalled / asymmetric visibility / damaged attachment projection parity with history
  const targetId=seededIds[994]; // seq 995
  const recallId=seededIds[995]; // seq 996
  assert.equal((await callRoute(`/api/rooms/general/messages/${targetId}/hide`,'minh',{method:'POST',data:{}})).status,200);
  assert.equal((await callRoute(`/api/rooms/general/messages/${recallId}/recall`,'jiwon',{method:'POST',data:{}})).status,200);
  assert.equal((await callRoute(`/api/rooms/general/messages/window?mode=around&anchor_id=${targetId}`,'minh')).status,409);
  assert.equal((await callRoute(`/api/rooms/general/messages/window?mode=around&anchor_id=${targetId}&limit=5`,'jiwon')).status,200);
  assert.equal((await callRoute(`/api/rooms/general/messages/window?mode=around&anchor_id=${recallId}`,'jiwon')).status,409);

  // Damaged attachment inventory does not stall window or history; matches history projection exactly.
  db.prepare("UPDATE attachment_inventory SET expected_json='[null]' WHERE message_id=?").run(seededIds[998]);
  const pgHist=await callRoute('/api/rooms/general/messages?after=990','minh');
  const pgWin=await callRoute('/api/rooms/general/messages/window?mode=latest&limit=10','minh');
  assert.equal(pgHist.status,200);
  assert.equal(pgWin.status,200);
  assert.deepEqual(pgWin.data.messages,pgHist.data.messages);
  assert.equal(pgWin.data.messages.find(m=>m.id===seededIds[998]).attachments_unavailable,true);

  // Also verify first_unread, before, and after modes on PG contract repository!
  assert.equal((await callRoute('/api/rooms/general/read','jiwon',{method:'POST',data:{seq:500}})).status,200);
  const pgFu=await callRoute('/api/rooms/general/messages/window?mode=first_unread&limit=21','jiwon');
  assert.equal(pgFu.status,200);
  assert.equal(pgFu.data.positioned_by,'first_unread');
  assert.equal(pgFu.data.first_unread.seq,501);
  assert.equal(pgFu.data.bounds.oldest_seq,491);
  assert.equal(pgFu.data.bounds.newest_seq,511);
  assert.equal(pgFu.data.event_watermark,1000);
  assert.equal(pgFu.data.event_cursor_eligible,true);
  const pgBefore=await callRoute('/api/rooms/general/messages/window?mode=before&anchor_seq=491&limit=10','jiwon');
  assert.equal(pgBefore.status,200);
  assert.equal(pgBefore.data.bounds.newest_seq,490);
  assert.equal(pgBefore.data.event_watermark,null);
  assert.equal(pgBefore.data.event_cursor_eligible,false);
  const pgAfter=await callRoute('/api/rooms/general/messages/window?mode=after&anchor_seq=511&limit=10','jiwon');
  assert.equal(pgAfter.status,200);
  assert.equal(pgAfter.data.bounds.oldest_seq,512);
  assert.equal(pgAfter.data.event_watermark,null);
  assert.equal(pgAfter.data.event_cursor_eligible,false);

  // Empty boundaries on PG contract repository (before seq=1, after newest seq=1000)
  const pgBeforeEmpty=await callRoute('/api/rooms/general/messages/window?mode=before&anchor_seq=1&limit=10','jiwon');
  assert.equal(pgBeforeEmpty.status,200);
  assert.deepEqual(pgBeforeEmpty.data.messages,[]);
  assert.deepEqual(pgBeforeEmpty.data.bounds,{oldest_seq:null,newest_seq:null,count:0});
  assert.equal(pgBeforeEmpty.data.has_older,false);
  assert.equal(pgBeforeEmpty.data.has_newer,true);
  assert.equal(pgBeforeEmpty.data.event_watermark,null);
  assert.equal(pgBeforeEmpty.data.event_cursor_eligible,false);
  const pgAfterEmpty=await callRoute('/api/rooms/general/messages/window?mode=after&anchor_seq=1000&limit=10','jiwon');
  assert.equal(pgAfterEmpty.status,200);
  assert.deepEqual(pgAfterEmpty.data.messages,[]);
  assert.deepEqual(pgAfterEmpty.data.bounds,{oldest_seq:null,newest_seq:null,count:0});
  assert.equal(pgAfterEmpty.data.has_older,true);
  assert.equal(pgAfterEmpty.data.has_newer,false);
  assert.equal(pgAfterEmpty.data.event_watermark,null);
  assert.equal(pgAfterEmpty.data.event_cursor_eligible,false);

  // Hidden + recalled + self-only unread fallback to latest_fallback on PG contract repository
  // Seeded seq 995 (minh, hidden by minh), 996 (jiwon, recalled), 997 (minh), 998 (jiwon), 999 (minh), 1000 (jiwon):
  // If jiwon reads through 994, hides 995, 997, 999 -> only own (998,1000) + recalled (996) + hidden remain -> latest_fallback!
  assert.equal((await callRoute('/api/rooms/general/read','jiwon',{method:'POST',data:{seq:994}})).status,200);
  for(const idx of [994,996,998]){
    assert.equal((await callRoute(`/api/rooms/general/messages/${seededIds[idx]}/hide`,'jiwon',{method:'POST',data:{}})).status,200);
  }
  const pgFuFallback=await callRoute('/api/rooms/general/messages/window?mode=first_unread&limit=10','jiwon');
  assert.equal(pgFuFallback.status,200);
  assert.equal(pgFuFallback.data.positioned_by,'latest_fallback');
  assert.deepEqual(pgFuFallback.data.first_unread,{last_read:994,seq:null,id:null});
  assert.equal(pgFuFallback.data.has_newer,false);
  assert.equal(pgFuFallback.data.event_watermark,1000);
  assert.equal(pgFuFallback.data.event_cursor_eligible,true);

  // Concurrent write (rooms FOR UPDATE) vs initial window (rooms FOR SHARE) serialization test!
  // Hold a send transaction right after acquiring FOR UPDATE so window(mode='latest') must wait
  // for it to commit before reading watermark and messages -> zero missed event.
  const ea=epochOf('general','minh');
  const eb=epochOf('general','jiwon');
  let releaseWrite;
  let writeEntered;
  const writeReady=new Promise(r=>{writeEntered=r;});
  const writeGate=new Promise(r=>{releaseWrite=r;});
  let interceptActive=true;
  setBeforeLockHook(async({room,mode})=>{
    if(interceptActive&&room==='general'&&mode==='SHARE'){
      // Ensure write acquired FOR UPDATE first, then release it while SHARE is queued behind it.
      await writeReady;
      setTimeout(()=>releaseWrite(),10);
    }
  });
  const origConnect=pool.connect;
  pool.connect=async()=>{
    const client=await origConnect();
    const origQ=client.query.bind(client);
    client.query=async(sql,args)=>{
      const r=await origQ(sql,args);
      if(interceptActive&&sql.includes('FOR UPDATE')&&args?.[0]==='general'){
        writeEntered();
        await writeGate;
      }
      return r;
    };
    return client;
  };
  const sendPromise=callRoute('/api/rooms/general/messages','minh',{
    method:'POST',data:{client_id:randomUUID(),membership_epoch:ea,text:'Concurrent PG send'}
  });
  await writeReady;
  const winPromise=callRoute('/api/rooms/general/messages/window?mode=latest&limit=10','jiwon');
  const [sentRes,winRes]=await Promise.all([sendPromise,winPromise]);
  interceptActive=false;
  pool.connect=origConnect;
  setBeforeLockHook(null);
  assert.equal(sentRes.status,201);
  assert.equal(winRes.status,200);
  // Because window waited for FOR UPDATE to commit, the concurrent send is ALREADY inside the snapshot AND covered by event_watermark!
  assert.ok(winRes.data.messages.some(m=>m.id===sentRes.data.message.id));
  const afterConcurrentSend=await callRoute(`/api/rooms/general/events?after=${winRes.data.event_watermark}`,'jiwon');
  assert.equal(afterConcurrentSend.data.events.length,0);

  // Post-snapshot send + edit MUST be delivered by /events?after=event_watermark with zero gaps!
  const postSend=await callRoute('/api/rooms/general/messages','jiwon',{
    method:'POST',data:{client_id:randomUUID(),membership_epoch:eb,text:'After PG snapshot'}
  });
  assert.equal(postSend.status,201);
  const postEdit=await callRoute(`/api/rooms/general/messages/${sentRes.data.message.id}/edit`,'minh',{
    method:'POST',data:{edit_id:randomUUID(),expected_revision:0,text:'Edited after PG snapshot'}
  });
  assert.equal(postEdit.status,200);
  const handoff=await callRoute(`/api/rooms/general/events?after=${winRes.data.event_watermark}`,'jiwon');
  assert.equal(handoff.status,200);
  assert.equal(handoff.data.events.length,2);
  assert.equal(handoff.data.events[0].message.id,postSend.data.message.id);
  assert.equal(handoff.data.events[1].message.id,sentRes.data.message.id);
  assert.equal(handoff.data.events[1].message.text,'Edited after PG snapshot');

  // Revoke & rejoin membership epoch check
  db.prepare("DELETE FROM members WHERE room_id='general' AND user_id='jiwon'").run();
  assert.equal((await callRoute('/api/rooms/general/messages/window','jiwon')).status,403);
  db.prepare("INSERT INTO members VALUES('general','jiwon')").run();
  const newEb=epochOf('general','jiwon');
  assert.notEqual(newEb,eb);
  assert.equal((await callRoute(`/api/rooms/general/messages/window?membership_epoch=${eb}`,'jiwon')).status,403);
  assert.equal((await callRoute(`/api/rooms/general/messages/window?membership_epoch=${newEb}`,'jiwon')).status,200);

  // Disabled actor fails closed (steady-state AND wait-on-room-lock race after FOR SHARE)
  db.prepare("UPDATE employee_profiles SET enabled=0 WHERE user_id='jiwon'").run();
  assert.equal((await callRoute('/api/rooms/general/messages/window','jiwon')).status,403);
  db.prepare("UPDATE employee_profiles SET enabled=1 WHERE user_id='jiwon'").run();

  // Reproduce narrow race: jiwon is enabled during pre-check, blocks on rooms FOR SHARE while a
  // room writer holds FOR UPDATE, admin disables jiwon before FOR UPDATE releases -> post-FOR SHARE
  // recheck MUST fail closed with 403 'Account unavailable'.
  let raceReleaseWrite,raceWriteEntered;
  const raceWriteReady=new Promise(r=>{raceWriteEntered=r;});
  const raceWriteGate=new Promise(r=>{raceReleaseWrite=r;});
  let raceActive=true;
  setBeforeLockHook(async({room,mode})=>{
    if(raceActive&&room==='general'&&mode==='SHARE'){
      await raceWriteReady;
      // Disable jiwon AFTER pre-lock enabled check already passed and BEFORE FOR SHARE is granted!
      db.prepare("UPDATE employee_profiles SET enabled=0 WHERE user_id='jiwon'").run();
      setTimeout(()=>raceReleaseWrite(),10);
    }
  });
  const origConnectRace=pool.connect;
  pool.connect=async()=>{
    const client=await origConnectRace();
    const origQ=client.query.bind(client);
    client.query=async(sql,args)=>{
      const r=await origQ(sql,args);
      if(raceActive&&sql.includes('FOR UPDATE')&&args?.[0]==='general'){
        raceWriteEntered();
        await raceWriteGate;
      }
      return r;
    };
    return client;
  };
  const raceSend=callRoute('/api/rooms/general/messages','minh',{
    method:'POST',data:{client_id:randomUUID(),membership_epoch:ea,text:'Lock holder during disable race'}
  });
  await raceWriteReady;
  const raceWin=callRoute('/api/rooms/general/messages/window?mode=latest&limit=5','jiwon');
  const [raceSendRes,raceWinRes]=await Promise.all([raceSend,raceWin]);
  raceActive=false;
  pool.connect=origConnectRace;
  setBeforeLockHook(null);
  assert.equal(raceSendRes.status,201);
  assert.equal(raceWinRes.status,403);
  assert.equal(raceWinRes.data.error,'Account unavailable');
  db.prepare("UPDATE employee_profiles SET enabled=1 WHERE user_id='jiwon'").run();

  // Fail-closed watermark check when room_events is missing a row
  db.prepare('DELETE FROM room_events WHERE message_id=?').run(postSend.data.message.id);
  assert.equal((await callRoute('/api/rooms/general/messages/window?mode=latest&limit=5','jiwon')).status,500);

  // Legacy history & events response shapes remain completely unchanged
  const legHist=await callRoute('/api/rooms/general/messages?after=995','jiwon');
  const legEv=await callRoute('/api/rooms/general/events?after=995','jiwon');
  assert.deepEqual(Object.keys(legHist.data).sort(),['messages','more','next']);
  assert.deepEqual(Object.keys(legEv.data).sort(),['events','more','next']);
});

test('SQLite hybrid postgresWorkspace fixture: mode=first_unread fails closed with 501 while latest/before/after/around remain operational',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-window-hybrid-'));
  const dbPath=join(dir,'hybrid.sqlite');
  let svc;
  try{
    const stubWorkspace={
      async chatList(){return null;},
      async saveChatList(){return {changed:false,version:0,preferences:{}};},
      async roomReaders(){return [];},
      async markRead(){return {last_seq:0,changed:false};}
    };
    svc=createDice({database:dbPath,postgresWorkspace:stubWorkspace});
    const base=await svc.start();
    const call=makeLocalClient(svc,base);
    const minh=(await call('/api/dev/login',{method:'POST',data:{user:'minh'}})).data.token;
    const sent=(await call('/api/rooms/general/messages',{method:'POST',token:minh,data:{client_id:randomUUID(),text:'Hybrid msg'}})).data.message;

    // first_unread cannot be proven atomic across SQLite messages + PG room_reads -> fails closed 501!
    const fu=await call('/api/rooms/general/messages/window?mode=first_unread',{token:minh});
    assert.equal(fu.status,501);

    // Other window modes only read SQLite messages/room_events and remain operational.
    const latest=await call('/api/rooms/general/messages/window?mode=latest&limit=10',{token:minh});
    assert.equal(latest.status,200);
    assert.equal(latest.data.messages.length,1);
    assert.equal(latest.data.messages[0].id,sent.id);
    const around=await call(`/api/rooms/general/messages/window?mode=around&anchor_id=${sent.id}&limit=10`,{token:minh});
    assert.equal(around.status,200);
    assert.equal(around.data.event_watermark,null);
    assert.equal(around.data.event_cursor_eligible,false);
  }finally{
    if(svc)await svc.close();
    await rm(dir,{recursive:true,force:true});
  }
});
