// Host-runnable PostgreSQL 17 Docker synthetic integration test for DICE-REA-M01 Phase A
// bounded message window API (GET /api/rooms/:room/messages/window).
// Uses an isolated disposable postgres:17-alpine container on 127.0.0.1; never touches live servers.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages,windowSql,gallerySql} from '../services/postgres-messages.mjs';

const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const docker=promisify(execFile);
const name='dice-window-m01-'+randomBytes(5).toString('hex');
const password=randomBytes(24).toString('hex');
const dir=await mkdtemp(join(tmpdir(),'dice-pg-window-'));
let started=false,pool,a,b;
const results=[];
const hash=buf=>createHash('sha256').update(buf).digest('hex');

function pass(testName,detail={}){const r={name:testName,status:'pass',...detail};results.push(r);console.log(JSON.stringify(r));}

async function req(base,path,token,data,status=200,{method}={}){
  const actualMethod=method??(data===undefined?'GET':'POST');
  const r=await fetch(base+path,{
    method:actualMethod,
    headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},
    body:data===undefined?undefined:JSON.stringify(data),
    signal:AbortSignal.timeout(20000)
  });
  const text=await r.text();
  if(status!==null&&r.status!==status)throw Error(`${actualMethod} ${path} expected ${status} got ${r.status} ${text}`);
  return {status:r.status,data:JSON.parse(text)};
}
const reqOk=async(base,path,token,data,status=200,opts)=>(await req(base,path,token,data,status,opts)).data;
const q=(sql,args=[])=>pool.query(sql,args);

function collectPlanNodes(node,out=[]){
  if(!node||typeof node!=='object')return out;
  out.push(node);
  if(Array.isArray(node.Plans))for(const child of node.Plans)collectPlanNodes(child,out);
  return out;
}
function collectPlanEntries(node,out=[],parentRelation=null){
  if(!node||typeof node!=='object')return out;
  const relation=node['Relation Name']??parentRelation;
  out.push({node,relation});
  if(Array.isArray(node.Plans))for(const child of node.Plans)collectPlanEntries(child,out,relation);
  return out;
}

function assertBoundedIndexPlan(explainRoot,{table,alias=null,expectedIndex,expectedRows,maxBuffers}){
  const nodes=collectPlanNodes(explainRoot.Plan);
  const seqScans=nodes.filter(n=>n['Node Type']==='Seq Scan'&&n['Relation Name']===table);
  assert.equal(seqScans.length,0,`Unexpected Seq Scan on ${table}: ${JSON.stringify(seqScans)}`);
  const idxNode=nodes.find(n=>n['Relation Name']===table&&(alias===null||n.Alias===alias)&&n['Index Name']===expectedIndex);
  assert.ok(idxNode,`Expected ${expectedIndex} scan on ${table}${alias?' ('+alias+')':''}; got nodes=${JSON.stringify(nodes.filter(n=>n['Relation Name']===table).map(n=>({type:n['Node Type'],alias:n.Alias,index:n['Index Name'],rows:n['Actual Rows'],filtered:n['Rows Removed by Filter']??0})))}`);
  const actualRows=idxNode['Actual Rows'];
  const removed=idxNode['Rows Removed by Filter']??0;
  const hit=idxNode['Shared Hit Blocks'];
  const read=idxNode['Shared Read Blocks'];
  assert.match(idxNode['Index Cond'],/room_id\s*=/);
  assert.equal(idxNode['Actual Loops'],1);
  assert.equal(actualRows,expectedRows);
  assert.equal(explainRoot.Plan['Actual Rows'],expectedRows);
  // Also reject a global index walk during hydration or reply lookup.
  const scans=nodes.filter(n=>n['Relation Name']===table).map(n=>({
    alias:n.Alias,index:n['Index Name'],condition:n['Index Cond'],
    rows:n['Actual Rows'],loops:n['Actual Loops'],filtered:n['Rows Removed by Filter']??0,
    buffers:n['Shared Hit Blocks']+n['Shared Read Blocks']
  }));
  for(const scan of scans){
    assert.equal(scan.filtered,0,JSON.stringify(scan));
    if(scan.alias==='m')assert.match(scan.condition,/\bseq\s*=/,JSON.stringify(scan));
    assert.ok(scan.rows*scan.loops<=expectedRows,JSON.stringify(scan));
    assert.ok(scan.buffers<=maxBuffers,JSON.stringify(scan));
  }
  return {
    scans,
    node_type:idxNode['Node Type'],
    index_name:idxNode['Index Name'],
    actual_rows:actualRows,
    rows_removed_by_filter:removed,
    shared_hit_blocks:hit,
    shared_read_blocks:read,
    execution_time_ms:explainRoot['Execution Time']
  };
}

try{
  await docker('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});
  started=true;
  const address=(await docker('docker',['port',name,'5432/tcp'],{timeout:8000})).stdout.trim();
  assert.match(address,/^127\.0\.0\.1:\d+$/);
  pool=new pg.Pool({host:'127.0.0.1',port:Number(address.split(':')[1]),user:'postgres',password,database:'postgres',max:16,connectionTimeoutMillis:2000});
  pool.on('error',()=>{});
  let ready=false;
  for(let i=0;i<80;i++){try{await q('SELECT 1');ready=true;break;}catch{await new Promise(r=>setTimeout(r,200));}}
  assert.ok(ready);
  for(const file of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql']){
    await q(await readFile(new URL('../infra/postgres/'+file,import.meta.url),'utf8'));
  }
  await q(`
    INSERT INTO users VALUES('minh','Minh'),('jiwon','Jiwon');
    INSERT INTO employee_profiles(user_id,enabled) VALUES('minh',1),('jiwon',1);
    INSERT INTO rooms(id,name,kind,created_by) VALUES
      ('general','General','group','minh'),
      ('private-minh','Private','group','minh'),
      ('noise-1','Noise 1','group','minh'),
      ('noise-2','Noise 2','group','minh'),
      ('noise-3','Noise 3','group','minh'),
      ('noise-4','Noise 4','group','minh');
    INSERT INTO members VALUES('general','minh'),('general','jiwon'),('private-minh','minh');
  `);
  a=createDice({database:join(dir,'auth-a.sqlite'),postgresCore:createPostgresMessages(pool)});
  b=createDice({database:join(dir,'auth-b.sqlite'),postgresCore:createPostgresMessages(pool)});
  const X=await a.start(),Y=await b.start();
  const login=async(base,user)=>(await reqOk(base,'/api/dev/login',null,{user})).token;
  const A=await login(X,'minh'),B=await login(Y,'jiwon');
  const ep=async(base,t,room='general')=>(await reqOk(base,'/api/rooms',t)).rooms.find(r=>r.id===room).membership_epoch;
  const send=(base,t,room,epoch,text,extra={})=>reqOk(base,`/api/rooms/${room}/messages`,t,{client_id:randomUUID(),membership_epoch:epoch,text,...extra},201);

  // 1. Bulk seed representative multi-room distribution:
  //    - 10,000 synthetic messages in 'general' (seq 1..10000, event_seq 1..10000)
  //    - 30,000 synthetic messages across 4 other rooms ('noise-1'..'noise-4', seq 10001..40000)
  //    Single-room tables can validly prefer backward messages_pkey (selectivity 1.0);
  //    multi-room distribution verifies messages_room_seq & room_events_room_seq with bounded rows/buffers.
  await q(`
    WITH gen AS (
      SELECT g, gen_random_uuid()::text AS id,
        CASE WHEN g%2=1 THEN 'minh' ELSE 'jiwon' END AS sender_id,
        gen_random_uuid()::text AS client_id,
        'SYNTHETIC pg17 msg ' || g AS text,
        to_char(timestamp '2027-01-01 00:00:00' + (g || ' seconds')::interval, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at
      FROM generate_series(1,10000) g
    ), ins_m AS (
      INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at)
      SELECT id,'general',sender_id,client_id,text,created_at FROM gen ORDER BY g
      RETURNING seq,id,room_id,created_at
    ), ins_inv AS (
      INSERT INTO attachment_inventory(message_id,expected_json,provenance)
      SELECT id,'[]'::jsonb,'captured' FROM ins_m
    )
    INSERT INTO room_events(room_id,message_id,event_type,created_at,revision)
    SELECT room_id,id,'message.created',created_at,0 FROM ins_m ORDER BY seq
  `);
  await q(`
    WITH gen AS (
      SELECT g, gen_random_uuid()::text AS id,
        'noise-' || (((g - 1) % 4) + 1) AS room_id,
        CASE WHEN g%2=1 THEN 'minh' ELSE 'jiwon' END AS sender_id,
        gen_random_uuid()::text AS client_id,
        'SYNTHETIC pg17 noise ' || g AS text,
        to_char(timestamp '2027-01-02 00:00:00' + (g || ' seconds')::interval, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at
      FROM generate_series(1,30000) g
    ), ins_m AS (
      INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at)
      SELECT id,room_id,sender_id,client_id,text,created_at FROM gen ORDER BY g
      RETURNING seq,id,room_id,created_at
    ), ins_inv AS (
      INSERT INTO attachment_inventory(message_id,expected_json,provenance)
      SELECT id,'[]'::jsonb,'captured' FROM ins_m
    )
    INSERT INTO room_events(room_id,message_id,event_type,created_at,revision)
    SELECT room_id,id,'message.created',created_at,0 FROM ins_m ORDER BY seq
  `);
  await q('VACUUM ANALYZE messages;');
  await q('VACUUM ANALYZE room_events;');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pZsAAAAASUVORK5CYII=','base64');
  const pngHash=hash(png),galleryIds=new Map();
  for(const seq of [1000,2000,3000,4000,5000,6000,7000,8000,9000,10000]){
    const {rows:[m]}=await q("SELECT id FROM messages WHERE room_id='general' AND seq=$1",[seq]);galleryIds.set(seq,m.id);
    const files=[{part:0,filename:`gallery-${seq}.png`,mime:'image/png',size:png.length,sha256:pngHash}];
    if(seq===5000)files.push({part:1,filename:'gallery-5000-part2.png',mime:'image/png',size:png.length,sha256:pngHash});
    await q('INSERT INTO message_attachments(message_id,filename,mime,size,sha256,content) VALUES($1,$2,$3,$4,$5,$6)',[m.id,files[0].filename,files[0].mime,files[0].size,files[0].sha256,png]);
    if(files.length>1)await q('INSERT INTO attachment_parts(message_id,part,filename,mime,size,sha256,content) VALUES($1,$2,$3,$4,$5,$6,$7)',[m.id,files[1].part,files[1].filename,files[1].mime,files[1].size,files[1].sha256,png]);
    await q("UPDATE attachment_inventory SET expected_json=$2::jsonb WHERE message_id=$1",[m.id,JSON.stringify(files)]);
  }
  await q(`
    WITH noise AS MATERIALIZED (SELECT id,seq FROM messages WHERE room_id LIKE 'noise-%'), inserted AS (
      INSERT INTO message_attachments(message_id,filename,mime,size,sha256,content)
      SELECT id,'noise-gallery-'||seq||'.png','image/png',$1,$2,$3 FROM noise
      RETURNING message_id
    ), inserted_parts AS (
      INSERT INTO attachment_parts(message_id,part,filename,mime,size,sha256,content)
      SELECT id,1,'noise-gallery-'||seq||'-part2.png','image/png',$1,$2,$3 FROM noise
      RETURNING message_id
    )
    UPDATE attachment_inventory i SET expected_json=jsonb_build_array(
      jsonb_build_object('part',0,'filename','noise-gallery-'||m.seq||'.png','mime','image/png','size',$1,'sha256',$2),
      jsonb_build_object('part',1,'filename','noise-gallery-'||m.seq||'-part2.png','mime','image/png','size',$1,'sha256',$2))
    FROM messages m JOIN inserted x ON x.message_id=m.id JOIN inserted_parts p ON p.message_id=m.id WHERE i.message_id=m.id
  `,[png.length,pngHash,png]);
  await q('VACUUM ANALYZE message_attachments;');await q('VACUUM ANALYZE attachment_parts;');await q('VACUUM ANALYZE attachment_inventory;');

  async function explain(sql,args){
    return (await q('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+sql,args)).rows[0]['QUERY PLAN'][0];
  }
  function summarizeGalleryPlan(plan){
    const entries=collectPlanEntries(plan.Plan),nodes=entries.map(x=>x.node);
    const scans=entries.filter(x=>x.node['Node Type']==='Seq Scan').map(({node:n,relation})=>({relation,alias:n.Alias,rows:n['Actual Rows'],loops:n['Actual Loops'],removed:n['Rows Removed by Filter']??0,buffers:(n['Shared Hit Blocks']??0)+(n['Shared Read Blocks']??0)}));
    const roomIndexEntry=entries.find(x=>x.relation==='messages'&&x.node['Index Name']==='messages_room_seq'),roomIndex=roomIndexEntry?.node;
    const indexes=entries.filter(x=>x.node['Node Type'].includes('Index Scan')).map(({node:n,relation})=>({type:n['Node Type'],relation,index:n['Index Name'],rows:n['Actual Rows'],loops:n['Actual Loops'],buffers:(n['Shared Hit Blocks']??0)+(n['Shared Read Blocks']??0),condition:n['Index Cond']}));
    return {execution_time_ms:plan['Execution Time'],shared_hit_blocks:plan.Plan['Shared Hit Blocks']??0,shared_read_blocks:plan.Plan['Shared Read Blocks']??0,
      room_index:roomIndex?{rows:roomIndex['Actual Rows'],loops:roomIndex['Actual Loops'],buffers:(roomIndex['Shared Hit Blocks']??0)+(roomIndex['Shared Read Blocks']??0),condition:roomIndex['Index Cond']}:null,
      seq_scans:scans,index_scans:indexes,node_types:nodes.map(n=>n['Node Type'])};
  }
  function assertGalleryPlan(label,summary){
    for(const table of ['messages','message_attachments','attachment_parts'])assert.equal(summary.seq_scans.some(n=>n.relation===table),false,`${label} gallery query must not seq-scan ${table}; complete EXPLAIN and summary were printed before these assertions`);
    assert.ok(summary.room_index,`${label} gallery query must scope message lookup with the existing room/sequence index`);
    assert.match(summary.room_index.condition,/room_id\s*=/);
  }
  const keys={table:'messages',alias:'k',expectedIndex:'messages_room_seq',expectedRows:51,maxBuffers:200};
  const explainPlans={
    latest:assertBoundedIndexPlan(await explain(windowSql.latest,['jiwon','general',51]),keys),
    before:assertBoundedIndexPlan(await explain(windowSql.before,['jiwon','general',5000,51]),keys),
    after:assertBoundedIndexPlan(await explain(windowSql.after,['jiwon','general',5000,51]),keys),
    afterEnd:assertBoundedIndexPlan(await explain(windowSql.after,['jiwon','general',10000,51]),{...keys,expectedRows:0}),
    firstUnread:assertBoundedIndexPlan(await explain(windowSql.firstUnread,['general',5000,'jiwon']),{...keys,expectedRows:1}),
    caughtUp:assertBoundedIndexPlan(await explain(windowSql.firstUnread,['general',10000,'jiwon']),{...keys,expectedRows:0}),
    watermark:assertBoundedIndexPlan(await explain(windowSql.watermark,['general']),{table:'room_events',expectedIndex:'room_events_room_seq',expectedRows:1,maxBuffers:20})
  };

  const latest=await reqOk(Y,'/api/rooms/general/messages/window?mode=latest&limit=50',B);
  assert.equal(latest.messages.length,50);
  assert.deepEqual(latest.messages.map(m=>m.seq),Array.from({length:50},(_,i)=>9951+i));
  assert.equal(latest.bounds.oldest_seq,9951);
  assert.equal(latest.bounds.newest_seq,10000);
  assert.equal(latest.has_older,true);
  assert.equal(latest.has_newer,false);
  assert.equal(latest.event_watermark,10000);
  assert.equal(latest.event_cursor_eligible,true);
  await req(Y,'/api/rooms/general/messages/window?limit=101',B,undefined,400);
  await req(Y,'/api/rooms/general/messages/window?offset=10',B,undefined,400);
  await req(Y,'/api/rooms/general/messages/window',B,{},405,{method:'POST'});
  pass('pg17_10k_latest_bounded_and_explain',{count:latest.messages.length,watermark:latest.event_watermark,total_table_rows:40000,explain:explainPlans});

  const mediaEpoch=await ep(Y,B),galleryAnchor=galleryIds.get(5000);
  const aroundGallery=await reqOk(Y,`/api/rooms/general/messages/gallery?mode=around&anchor_id=${galleryAnchor}&anchor_part=0&limit=30&membership_epoch=${mediaEpoch}`,B);
  assert.equal(aroundGallery.total,11);assert.equal(aroundGallery.items.length,11);assert.equal(aroundGallery.start_index,0);
  assert.deepEqual(aroundGallery.items.filter(x=>x.id===galleryAnchor).map(x=>x.a.filename),['gallery-5000.png','gallery-5000-part2.png']);
  assert.ok(aroundGallery.items.every(x=>JSON.stringify(Object.keys(x).sort())==='["a","id","part","seq"]'&&JSON.stringify(Object.keys(x.a).sort())==='["filename","mime","part","size"]'));
  assert.doesNotMatch(gallerySql.count,/\bm\.text\b|\bcontent\b/i);
  await q('INSERT INTO message_visibility(message_id,user_id) VALUES($1,$2)',[galleryIds.get(6000),'jiwon']);
  await q('INSERT INTO message_recalls(message_id,recalled_at) VALUES($1,$2)',[galleryIds.get(7000),new Date().toISOString()]);
  const refreshedGallery=await reqOk(Y,`/api/rooms/general/messages/gallery?mode=around&anchor_id=${galleryAnchor}&anchor_part=0&limit=30&membership_epoch=${mediaEpoch}`,B);
  assert.equal(refreshedGallery.total,9);assert.ok(!refreshedGallery.items.some(x=>x.id===galleryIds.get(6000)||x.id===galleryIds.get(7000)));
  await req(Y,`/api/rooms/general/messages/${galleryIds.get(6000)}/attachment?preview=1&part=0`,B,undefined,409);
  await req(Y,`/api/rooms/general/messages/${galleryIds.get(7000)}/attachment?preview=1&part=0`,B,undefined,409);
  await req(Y,`/api/rooms/general/messages/gallery?mode=around&anchor_id=${galleryAnchor}&anchor_part=0&limit=30&membership_epoch=${'f'.repeat(32)}`,B,undefined,403);
  await req(Y,`/api/rooms/private-minh/messages/gallery?mode=around&anchor_id=${galleryAnchor}&anchor_part=0&limit=30`,B,undefined,403);
  const rawGalleryExplain={count:await explain(gallerySql.count,['general','jiwon']),page:await explain(gallerySql.before,['general','jiwon',5000,0,30])};
  console.log(JSON.stringify({name:'pg17_gallery_metadata_complete_actual_explain',room_messages:10000,room_image_entries:11,cross_room_multipart_messages:30000,cross_room_image_rows:60000,plans:rawGalleryExplain},null,2));
  const galleryExplain={count:summarizeGalleryPlan(rawGalleryExplain.count),page:summarizeGalleryPlan(rawGalleryExplain.page)};
  console.log(JSON.stringify({name:'pg17_gallery_metadata_plan_summary',plans:galleryExplain},null,2));
  assertGalleryPlan('count',galleryExplain.count);assertGalleryPlan('page',galleryExplain.page);
  pass('pg17_gallery_metadata_acl_sparse_10k_and_query_cost',{room_messages:10000,room_image_messages:10,room_image_entries:11,cross_room_multipart_messages:30000,cross_room_image_rows:60000,metadata_items_max:30,initial_items:aroundGallery.items.length,after_hide_recall:refreshedGallery.total,
    body_or_blob_selected:false,room_scope_index:'messages_room_seq',cross_room_message_scan:false,explain:galleryExplain});

  // 2. before/after empty boundaries, watermark null, and around seq/id/backfill.
  const beforeEmpty=await reqOk(Y,'/api/rooms/general/messages/window?mode=before&anchor_seq=1&limit=20',B);
  assert.deepEqual(beforeEmpty.messages,[]);
  assert.deepEqual(beforeEmpty.bounds,{oldest_seq:null,newest_seq:null,count:0});
  assert.equal(beforeEmpty.has_older,false);
  assert.equal(beforeEmpty.has_newer,true);
  assert.equal(beforeEmpty.event_watermark,null);
  assert.equal(beforeEmpty.event_cursor_eligible,false);

  const afterEmpty=await reqOk(Y,'/api/rooms/general/messages/window?mode=after&anchor_seq=10000&limit=20',B);
  assert.deepEqual(afterEmpty.messages,[]);
  assert.deepEqual(afterEmpty.bounds,{oldest_seq:null,newest_seq:null,count:0});
  assert.equal(afterEmpty.has_older,true);
  assert.equal(afterEmpty.has_newer,false);
  assert.equal(afterEmpty.event_watermark,null);
  assert.equal(afterEmpty.event_cursor_eligible,false);

  const midRow=(await q("SELECT seq,id FROM messages WHERE room_id='general' AND seq=5000")).rows[0];
  const aroundBySeq=await reqOk(Y,'/api/rooms/general/messages/window?mode=around&anchor_seq=5000&limit=21',B);
  const aroundById=await reqOk(Y,`/api/rooms/general/messages/window?mode=around&anchor_id=${midRow.id}&limit=21`,B);
  assert.deepEqual(aroundBySeq,aroundById);
  assert.deepEqual(aroundBySeq.bounds,{oldest_seq:4990,newest_seq:5010,count:21});
  assert.equal(aroundBySeq.has_older,true);
  assert.equal(aroundBySeq.has_newer,true);
  assert.equal(aroundBySeq.event_watermark,null);
  assert.equal(aroundBySeq.event_cursor_eligible,false);

  const aroundStart=await reqOk(Y,'/api/rooms/general/messages/window?mode=around&anchor_seq=2&limit=10',B);
  assert.deepEqual(aroundStart.bounds,{oldest_seq:1,newest_seq:10,count:10});
  assert.equal(aroundStart.has_older,false);
  assert.equal(aroundStart.has_newer,true);
  assert.equal(aroundStart.event_watermark,null);

  const aroundEnd=await reqOk(Y,'/api/rooms/general/messages/window?mode=around&anchor_seq=9999&limit=10',B);
  assert.deepEqual(aroundEnd.bounds,{oldest_seq:9991,newest_seq:10000,count:10});
  assert.equal(aroundEnd.has_older,true);
  assert.equal(aroundEnd.has_newer,false);
  assert.equal(aroundEnd.event_watermark,null);

  const prevSlice=await reqOk(Y,'/api/rooms/general/messages/window?mode=before&anchor_seq=4990&limit=15',B);
  assert.deepEqual(prevSlice.bounds,{oldest_seq:4975,newest_seq:4989,count:15});
  assert.equal(prevSlice.event_watermark,null);
  assert.equal(prevSlice.event_cursor_eligible,false);

  const nextSlice=await reqOk(Y,'/api/rooms/general/messages/window?mode=after&anchor_seq=5010&limit=15',B);
  assert.deepEqual(nextSlice.bounds,{oldest_seq:5011,newest_seq:5025,count:15});
  assert.equal(nextSlice.event_watermark,null);
  assert.equal(nextSlice.event_cursor_eligible,false);
  pass('pg17_before_after_empty_boundaries_and_around_backfill',{empty_before:true,empty_after:true,around_seq_id_equal:true,start_end_backfill:true});

  // 3. first_unread / read / latest_fallback (including self + hidden + recalled unread fallback).
  const ea0=await ep(X,A),eb0=await ep(Y,B);
  assert.equal((await reqOk(Y,'/api/rooms/general/read',B,{seq:5000})).last_seq,5000);
  const fuMid=await reqOk(Y,'/api/rooms/general/messages/window?mode=first_unread&limit=21',B);
  assert.equal(fuMid.positioned_by,'first_unread');
  assert.equal(fuMid.first_unread.last_read,5000);
  assert.equal(fuMid.first_unread.seq,5001);
  assert.deepEqual(fuMid.bounds,{oldest_seq:4991,newest_seq:5011,count:21});
  assert.equal(fuMid.has_older,true);
  assert.equal(fuMid.has_newer,true);
  assert.equal(fuMid.event_watermark,10000);
  assert.equal(fuMid.event_cursor_eligible,true);

  assert.equal((await reqOk(Y,'/api/rooms/general/read',B,{seq:10000})).last_seq,10000);
  const fuTail=await reqOk(Y,'/api/rooms/general/messages/window?mode=first_unread&limit=20',B);
  assert.equal(fuTail.positioned_by,'latest_fallback');
  assert.deepEqual(fuTail.first_unread,{last_read:10000,seq:null,id:null});
  assert.equal(fuTail.has_newer,false);
  assert.equal(fuTail.event_watermark,10000);
  assert.equal(fuTail.event_cursor_eligible,true);

  // Send self + hidden + recalled after last_read=10000 -> must fall back to latest_fallback.
  const selfAfter=(await send(Y,B,'general',eb0,'SYNTHETIC self after read')).message;
  const hiddenAfter=(await send(X,A,'general',ea0,'SYNTHETIC hidden after read')).message;
  const recalledAfter=(await send(X,A,'general',ea0,'SYNTHETIC recalled after read')).message;
  await reqOk(Y,`/api/rooms/general/messages/${hiddenAfter.id}/hide`,B,{});
  await reqOk(X,`/api/rooms/general/messages/${recalledAfter.id}/recall`,A,{});
  const fuSuppressed=await reqOk(Y,'/api/rooms/general/messages/window?mode=first_unread&limit=10',B);
  assert.equal(fuSuppressed.positioned_by,'latest_fallback');
  assert.deepEqual(fuSuppressed.first_unread,{last_read:10000,seq:null,id:null});
  assert.equal(fuSuppressed.has_newer,false);
  assert.equal(fuSuppressed.bounds.newest_seq,recalledAfter.seq);
  assert.ok(fuSuppressed.messages.some(m=>m.id===selfAfter.id));
  assert.equal(fuSuppressed.event_cursor_eligible,true);
  pass('pg17_first_unread_read_and_latest_fallback',{positioned_first_unread:5001,caught_up_fallback:true,suppressed_unread_fallback:true});

  // 4. Canonical legacy projection parity: edit, partial quote, hide, recall, attachments (healthy + damaged).
  const beforeRichSeq=recalledAfter.seq;
  const file0=Buffer.from('SYNTHETIC pg17 attachment part 0');
  const file1=Buffer.from('SYNTHETIC pg17 attachment part 1');
  const r1=(await send(X,A,'general',ea0,'A😀 @Jiwon bold',{
    mentions:['jiwon'],
    mention_spans:[{user_id:'jiwon',start:4,end:10,label:'@Jiwon'}],
    format:[{style:'bold',start:11,end:15}],
    attachments:[{filename:'p0.txt',data:file0.toString('base64')},{filename:'p1.txt',data:file1.toString('base64')}]
  })).message;
  const r2=(await send(Y,B,'general',eb0,'SYNTHETIC partial quote',{reply_to:r1.id,reply_range:{start:1,end:3,revision:0}})).message;
  const preEditWin=await reqOk(Y,'/api/rooms/general/messages/window?mode=latest&limit=5',B);
  const preR2=preEditWin.messages.find(m=>m.id===r2.id);
  assert.equal(preR2.reply_partial,true);
  assert.equal(preR2.reply_text,'😀');
  assert.deepEqual(preR2.reply_range,{start:1,end:3,revision:0});

  await reqOk(X,`/api/rooms/general/messages/${r1.id}/edit`,A,{edit_id:randomUUID(),expected_revision:0,text:'Edited @Jiwon text'});
  const r3=(await send(X,A,'general',ea0,'PG hide target')).message;
  const r4=(await send(Y,B,'general',eb0,'PG reply to hidden',{reply_to:r3.id})).message;
  await reqOk(X,`/api/rooms/general/messages/${r3.id}/edit`,A,{edit_id:randomUUID(),expected_revision:0,text:'PG edited before hide'});
  const r5=(await send(X,A,'general',ea0,'PG recall target')).message;
  await reqOk(X,`/api/rooms/general/messages/${r5.id}/edit`,A,{edit_id:randomUUID(),expected_revision:0,text:'PG edited before recall'});
  const r6=(await send(Y,B,'general',eb0,'PG trailing visible')).message;
  await reqOk(X,`/api/rooms/general/messages/${r3.id}/hide`,A,{});
  await reqOk(X,`/api/rooms/general/messages/${r5.id}/recall`,A,{});

  // Damage attachment part 1 on r1 -> window must remain readable with attachments_unavailable:true & part 0 preserved.
  await q('DELETE FROM attachment_parts WHERE message_id=$1 AND part=1',[r1.id]);

  // Byte-for-byte parity with legacy GET /messages for both minh and jiwon!
  for(const [label,baseUrl,tok] of [['minh',X,A],['jiwon',Y,B]]){
    const hist=await reqOk(baseUrl,`/api/rooms/general/messages?after=${beforeRichSeq}`,tok);
    const win=await reqOk(baseUrl,`/api/rooms/general/messages/window?mode=latest&limit=${hist.messages.length}`,tok);
    assert.deepEqual(Object.keys(hist).sort(),['messages','more','next']);
    assert.deepEqual(win.messages,hist.messages,`Canonical projection parity mismatch for ${label}`);
  }
  const winMinh=await reqOk(X,'/api/rooms/general/messages/window?mode=latest&limit=10',A);
  const winJiwon=await reqOk(Y,'/api/rooms/general/messages/window?mode=latest&limit=10',B);
  assert.equal(winMinh.messages.find(m=>m.id===r3.id).hidden,true);
  assert.equal(winMinh.messages.find(m=>m.id===r3.id).text,'');
  assert.equal(winMinh.messages.find(m=>m.id===r4.id).reply_text,null);
  assert.equal(winJiwon.messages.find(m=>m.id===r3.id).hidden,false);
  assert.equal(winJiwon.messages.find(m=>m.id===r3.id).text,'PG edited before hide');
  assert.equal(winJiwon.messages.find(m=>m.id===r4.id).reply_text,'PG edited before hide');
  assert.equal(winJiwon.messages.find(m=>m.id===r2.id).reply_range,null);
  assert.equal(winJiwon.messages.find(m=>m.id===r2.id).reply_text,null);
  assert.equal(winJiwon.messages.find(m=>m.id===r5.id).recalled,true);
  assert.equal(winJiwon.messages.find(m=>m.id===r5.id).text,'Message recalled');
  const r1Proj=winJiwon.messages.find(m=>m.id===r1.id);
  assert.equal(r1Proj.attachments_unavailable,true);
  assert.equal(r1Proj.attachments.length,1);
  assert.equal(r1Proj.attachments[0].sha256,hash(file0));

  // Asymmetric around 409/200 and boundary pagination across hidden/recalled edges
  await req(X,`/api/rooms/general/messages/window?mode=around&anchor_id=${r3.id}`,A,undefined,409);
  const jiwonAroundR3=await reqOk(Y,`/api/rooms/general/messages/window?mode=around&anchor_id=${r3.id}&limit=3`,B);
  assert.equal(jiwonAroundR3.messages.length,3);
  await req(X,`/api/rooms/general/messages/window?mode=around&anchor_id=${r5.id}`,A,undefined,409);
  await req(Y,`/api/rooms/general/messages/window?mode=around&anchor_id=${r5.id}`,B,undefined,409);
  const afterR5=await reqOk(Y,`/api/rooms/general/messages/window?mode=after&anchor_seq=${r5.seq}&limit=5`,B);
  assert.deepEqual(afterR5.messages.map(m=>m.id),[r6.id]);
  const legacyEvCheck=await reqOk(Y,`/api/rooms/general/events?after=${beforeRichSeq}`,B);
  assert.deepEqual(Object.keys(legacyEvCheck).sort(),['events','more','next']);
  pass('pg17_canonical_legacy_projection_parity',{both_actors_parity:true,stale_quote:true,asymmetric_hide:true,damaged_attachment_prefix:true});

  // 5. Sanctioned concurrent send + edit + recall + hide alongside window snapshots & older pagination.
  const ea=await ep(X,A),eb=await ep(Y,B);
  const editTargets=[];
  for(let i=0;i<4;i++)editTargets.push((await send(X,A,'general',ea,`SYNTHETIC edit target ${i}`)).message);
  const recallTargets=[];
  for(let i=0;i<2;i++)recallTargets.push((await send(X,A,'general',ea,`SYNTHETIC recall target ${i}`)).message);
  const hideTargets=[];
  for(let i=0;i<2;i++)hideTargets.push((await send(X,A,'general',ea,`SYNTHETIC hide target ${i}`)).message);
  const boundarySeq=editTargets[0].seq;

  const writeJobs=Array.from({length:20},(_,i)=>send(i%2?X:Y,i%2?A:B,'general',i%2?ea:eb,`SYNTHETIC concurrent ${i}`));
  const editJobs=editTargets.map((m,i)=>reqOk(X,`/api/rooms/general/messages/${m.id}/edit`,A,{edit_id:randomUUID(),expected_revision:0,text:`SYNTHETIC concurrent edited ${i}`}));
  const recallJobs=recallTargets.map(m=>reqOk(X,`/api/rooms/general/messages/${m.id}/recall`,A,{}));
  const hideJobs=hideTargets.map(m=>reqOk(Y,`/api/rooms/general/messages/${m.id}/hide`,B,{}));
  const snapJobs=Array.from({length:10},()=>reqOk(Y,'/api/rooms/general/messages/window?mode=latest&limit=50',B));
  const olderJobs=Array.from({length:4},()=>reqOk(Y,`/api/rooms/general/messages/window?mode=before&anchor_seq=${boundarySeq}&limit=20`,B));

  const [writeResults,editResults,,,snapResults,olderResults]=await Promise.all([
    Promise.all(writeJobs),Promise.all(editJobs),Promise.all(recallJobs),Promise.all(hideJobs),Promise.all(snapJobs),Promise.all(olderJobs)
  ]);
  for(const o of olderResults){assert.equal(o.event_watermark,null);assert.equal(o.event_cursor_eligible,false);}
  const allWrittenIds=new Set(writeResults.map(r=>r.message.id));
  const editedTexts=new Map(editResults.map(r=>[r.message.id,r.message.text]));
  for(const s of snapResults){
    const seen=new Map(s.messages.map(m=>[m.id,m]));
    let cur=s.event_watermark,more=true;
    while(more){
      const ev=await reqOk(Y,'/api/rooms/general/events?after='+cur,B);
      for(const e of ev.events)seen.set(e.message.id,e.message);
      cur=ev.next;more=ev.more;
    }
    for(const wid of allWrittenIds)assert.ok(seen.has(wid),'Snapshot + events handoff missed concurrent send');
    for(const [eid,expectedText] of editedTexts)assert.equal(seen.get(eid)?.text,expectedText,'Snapshot + events handoff missed concurrent edit');
  }
  const socialJiwon=await reqOk(Y,'/api/rooms/general/social',B);
  for(const m of recallTargets)assert.ok(socialJiwon.recalled.includes(m.id));
  for(const m of hideTargets)assert.ok(socialJiwon.hidden.includes(m.id));
  pass('pg17_sanctioned_concurrent_send_edit_recall_hide_handoff',{sends:20,edits:4,recalls:2,hides:2,snapshots:10,older_pages:4});

  // 6. Cross-room anchor oracle (both anchor_id and anchor_seq) + sanctioned management revoke/rejoin + stale epoch.
  const priv=(await send(X,A,'private-minh',await ep(X,A,'private-minh'),'Private secret')).message;
  await req(Y,'/api/rooms/private-minh/messages/window',B,undefined,403);
  for(const mode of ['around','before','after']){
    const crossId=await req(X,`/api/rooms/general/messages/window?mode=${mode}&anchor_id=${priv.id}`,A,undefined,404);
    const missingId=await req(X,`/api/rooms/general/messages/window?mode=${mode}&anchor_id=${randomUUID()}`,A,undefined,404);
    assert.deepEqual(crossId.data,missingId.data);
    const crossSeq=await req(X,`/api/rooms/general/messages/window?mode=${mode}&anchor_seq=${priv.seq}`,A,undefined,404);
    const missingSeq=await req(X,`/api/rooms/general/messages/window?mode=${mode}&anchor_seq=99999999`,A,undefined,404);
    assert.deepEqual(crossSeq.data,missingSeq.data);
  }

  // Sanctioned concurrent revoke via /api/rooms/general/management
  const revokeJob=reqOk(X,'/api/rooms/general/management',A,{action:'remove',user_id:'jiwon'});
  const revokeReads=Promise.all(Array.from({length:6},()=>req(Y,'/api/rooms/general/messages/window?mode=latest&limit=10',B,undefined,null)));
  const [,revokeReadResults]=await Promise.all([revokeJob,revokeReads]);
  for(const r of revokeReadResults)assert.ok([200,403].includes(r.status),`Expected 200 or 403 during revoke, got ${r.status}`);
  await req(Y,'/api/rooms/general/messages/window',B,undefined,403);
  await req(Y,`/api/rooms/general/messages/window?membership_epoch=${eb}`,B,undefined,403);

  // Sanctioned rejoin via /api/rooms/general/management
  await reqOk(X,'/api/rooms/general/management',A,{action:'add',members:['jiwon']});
  const freshEb=await ep(Y,B);
  assert.notEqual(freshEb,eb);
  await req(Y,`/api/rooms/general/messages/window?membership_epoch=${eb}`,B,undefined,403);
  const rejoined=await reqOk(Y,`/api/rooms/general/messages/window?membership_epoch=${freshEb}&limit=5`,B);
  assert.equal(rejoined.membership_epoch,freshEb);
  pass('pg17_management_revoke_rejoin_and_cross_room_oracle',{anchor_id_and_seq_no_oracle:true,concurrent_management_revoke:true,stale_epoch_denied:true,fresh_epoch_allowed:true});

  // 7. Narrow disabled-account race on real PG17:
  // Hold rooms FOR UPDATE -> launch jiwon window (passes authorize & pre-check while enabled=1, blocks on FOR SHARE)
  // -> disable jiwon in employee_profiles -> release FOR UPDATE -> post-FOR SHARE recheck MUST fail closed with 403!
  const holder=await pool.connect();
  let disabledRaceRes;
  try{
    await holder.query('BEGIN');
    await holder.query("SELECT id FROM rooms WHERE id='general' FOR UPDATE");
    const blockedReq=req(Y,'/api/rooms/general/messages/window?mode=latest&limit=5',B,undefined,null);
    let observedWaiter=false;
    for(let i=0;i<200;i++){
      const w=await q("SELECT 1 FROM pg_stat_activity WHERE state='active' AND wait_event_type='Lock' AND query LIKE '%rooms%FOR SHARE%'");
      if(w.rowCount>0){observedWaiter=true;break;}
      await new Promise(r=>setTimeout(r,15));
    }
    assert.ok(observedWaiter,'Expected window transaction to block on rooms FOR SHARE');
    await q("UPDATE employee_profiles SET enabled=0 WHERE user_id='jiwon'");
    await holder.query('ROLLBACK');
    disabledRaceRes=await blockedReq;
  }finally{
    try{await holder.query('ROLLBACK');}catch{}
    holder.release();
    await q("UPDATE employee_profiles SET enabled=1 WHERE user_id='jiwon'");
  }
  assert.equal(disabledRaceRes.status,403);
  assert.equal(disabledRaceRes.data.error,'Account unavailable');
  await reqOk(Y,'/api/rooms/general/messages/window?mode=latest&limit=5',B);
  pass('pg17_disabled_account_post_lock_race_fail_closed',{blocked_on_for_share:true,rejected_status:403});

  // 8. Missing room_events fail-closed check (500 on both latest and first_unread).
  const priorNewestSeq=(await reqOk(Y,'/api/rooms/general/messages/window?mode=latest&limit=1',B)).messages[0].seq;
  const failTarget=(await send(X,A,'general',await ep(X,A),'SYNTHETIC fail-closed event target')).message;
  // Mark jiwon read right before failTarget so first_unread positions directly on failTarget!
  await reqOk(Y,'/api/rooms/general/read',B,{seq:priorNewestSeq});
  await q('DELETE FROM room_events WHERE message_id=$1',[failTarget.id]);
  await req(Y,'/api/rooms/general/messages/window?mode=latest&limit=5',B,undefined,500);
  await req(Y,'/api/rooms/general/messages/window?mode=first_unread&limit=5',B,undefined,500);
  pass('pg17_missing_event_fail_closed',{latest_500:true,first_unread_500:true});
}finally{
  await a?.close();await b?.close();await pool?.end();
  let removed=!started;
  if(started){await docker('docker',['stop','-t','3',name],{timeout:15000});try{await docker('docker',['container','inspect',name],{timeout:5000});}catch{removed=true;}}
  await rm(dir,{recursive:true,force:true});
  await writeFile(process.argv[2]||join(tmpdir(),'dice-pg-window-m01-qa.json'),JSON.stringify({results,containerRemoved:removed,scope:'PostgreSQL 17 synthetic M01 window API verification; no live server'},null,2));
}
