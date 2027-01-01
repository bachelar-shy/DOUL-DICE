import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createSqliteMessageGallery,parseMessageGalleryQuery} from '../services/message-gallery.mjs';

const epoch='0123456789abcdef0123456789abcdef';
const image=(filename,part=0)=>({filename,mime:'image/png',size:12,sha256:(String(part)+filename).padEnd(64,'a').slice(0,64),part});
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec(`
  CREATE TABLE rooms(id TEXT PRIMARY KEY);
  CREATE TABLE members(room_id TEXT,user_id TEXT,PRIMARY KEY(room_id,user_id));
  CREATE TABLE employee_profiles(user_id TEXT PRIMARY KEY,enabled INTEGER);
  CREATE TABLE member_epochs(room_id TEXT,user_id TEXT,epoch TEXT,PRIMARY KEY(room_id,user_id));
  CREATE TABLE messages(seq INTEGER PRIMARY KEY,id TEXT UNIQUE,room_id TEXT);
  CREATE TABLE message_attachments(message_id TEXT PRIMARY KEY,filename TEXT,mime TEXT,size INTEGER,sha256 TEXT);
  CREATE TABLE attachment_parts(message_id TEXT,part INTEGER,filename TEXT,mime TEXT,size INTEGER,sha256 TEXT,PRIMARY KEY(message_id,part));
  CREATE TABLE attachment_inventory(message_id TEXT PRIMARY KEY,expected_json TEXT,provenance TEXT);
  CREATE TABLE message_visibility(message_id TEXT,user_id TEXT,PRIMARY KEY(message_id,user_id));
  CREATE TABLE message_recalls(message_id TEXT PRIMARY KEY);
  INSERT INTO rooms VALUES('general'),('other');INSERT INTO members VALUES('general','minh'),('general','jiwon'),('other','minh');
  INSERT INTO employee_profiles VALUES('minh',1),('jiwon',1);INSERT INTO member_epochs VALUES('general','minh','${epoch}'),('general','jiwon','${epoch}'),('other','minh','${epoch}');
 `);
 const insert=db.prepare('INSERT INTO messages VALUES(?,?,?)'),primary=db.prepare('INSERT INTO message_attachments VALUES(?,?,?,?,?)'),part=db.prepare('INSERT INTO attachment_parts VALUES(?,?,?,?,?,?)'),inventory=db.prepare("INSERT INTO attachment_inventory VALUES(?,?,'captured')");
 const ids=[];
 for(let seq=1;seq<=80;seq++){
  const id=randomUUID();insert.run(seq,id,'general');ids.push(id);
  const files=seq===40?[image('multipart-0.png'),image('multipart-1.png',1),image('multipart-2.png',2)]:seq%5===0?[image('image-'+seq+'.png')]:[];
  if(files.length){primary.run(id,files[0].filename,files[0].mime,files[0].size,files[0].sha256);for(const f of files.slice(1))part.run(id,f.part,f.filename,f.mime,f.size,f.sha256)}
  inventory.run(id,JSON.stringify(files));
 }
 const crossId=randomUUID();insert.run(81,crossId,'other');primary.run(crossId,'cross-room.png','image/png',12,image('cross-room.png').sha256);inventory.run(crossId,JSON.stringify([image('cross-room.png')]));
 const hidden=ids[9],recalled=ids[14];
 return {db,ids,hidden,recalled,crossId,gallery:createSqliteMessageGallery({db,rooms:{member:(r,a)=>!!db.prepare('SELECT 1 FROM members WHERE room_id=? AND user_id=?').get(r,a)}})};
}
const params=(values={})=>new URLSearchParams({anchor_id:randomUUID(),membership_epoch:epoch,...values});

test('gallery cursor strictly validates bounded parameters',()=>{
 assert.equal(parseMessageGalleryQuery(params({mode:'around',limit:'30'})).limit,30);
 for(const p of [params({limit:'31'}),params({limit:'0'}),params({anchor_part:'5'}),params({mode:'latest'}),params({extra:'x'}),params({membership_epoch:'bad'})])assert.throws(()=>parseMessageGalleryQuery(p));
});

test('SQLite gallery cursor returns metadata only, orders multipart, and pages with exact rank and total',()=>{
 const f=fixture();try{
  const anchor=f.ids[39],around=f.gallery.query('general','minh',params({anchor_id:anchor,anchor_part:'1',mode:'around',limit:'9'}));
  assert.equal(around.items.length,9);assert.equal(around.items[4].id,anchor);assert.equal(around.items[4].a.filename,'multipart-1.png');
  assert.equal(around.total,18);assert.equal(around.start_index,4);assert.equal(around.has_before,true);assert.equal(around.has_after,true);
  assert.ok(around.items.every(x=>!('text'in x)&&!('content'in x)&&!('sha256'in x)));
  assert.deepEqual(around.items.filter(x=>x.id===anchor).map(x=>x.a.filename),['multipart-0.png','multipart-1.png','multipart-2.png']);
  assert.ok(!around.items.some(x=>x.id===f.crossId));
  const previous=f.gallery.query('general','minh',params({anchor_id:anchor,anchor_part:'0',mode:'before',limit:'3'}));
  const next=f.gallery.query('general','minh',params({anchor_id:anchor,anchor_part:'1',mode:'after',limit:'3'}));
  assert.equal(previous.items.length,3);assert.deepEqual(previous.items.map(x=>[x.id,x.part]),[[f.ids[24],0],[f.ids[29],0],[f.ids[34],0]]);
  assert.deepEqual(next.items.map(x=>[x.id,x.part]),[[f.ids[39],2],[f.ids[44],0],[f.ids[49],0]]);
  assert.equal(previous.start_index,4);assert.equal(next.start_index,9);
  assert.equal(next.total,around.total);
  f.db.prepare('INSERT INTO message_visibility VALUES(?,?)').run(f.hidden,'minh');f.db.prepare('INSERT INTO message_recalls VALUES(?)').run(f.recalled);
  const filtered=f.gallery.query('general','minh',params({anchor_id:anchor,anchor_part:'1',mode:'around',limit:'30'}));
  assert.equal(filtered.total,16);assert.ok(!filtered.items.some(x=>x.id===f.hidden||x.id===f.recalled));
 }finally{f.db.close()}
});

test('SQLite gallery cursor denies wrong room, outsider, disabled actor, and stale epoch without returning metadata',()=>{
 const f=fixture();try{
  const anchor=f.ids[39],q=params({anchor_id:anchor,mode:'around'});
  assert.throws(()=>f.gallery.query('general','nobody',q),{status:403});
  assert.throws(()=>f.gallery.query('other','minh',q),{status:404});
  assert.throws(()=>f.gallery.query('general','minh',params({anchor_id:anchor,membership_epoch:'ffffffffffffffffffffffffffffffff'})),{status:403});
  f.db.prepare('UPDATE employee_profiles SET enabled=0 WHERE user_id=?').run('minh');
  assert.throws(()=>f.gallery.query('general','minh',q),{status:403});
 }finally{f.db.close()}
});

test('SQLite cursor rechecks nonresident hide and recall on each page request',()=>{
 const f=fixture();try{
  const query=(mode,anchor)=>f.gallery.query('general','minh',params({anchor_id:anchor,mode,limit:'30'}));
  const anchor=f.ids[79],first=query('before',anchor);assert.ok(first.items.some(x=>x.id===f.hidden));assert.ok(first.items.some(x=>x.id===f.recalled));
  f.db.prepare('INSERT INTO message_visibility VALUES(?,?)').run(f.hidden,'minh');f.db.prepare('INSERT INTO message_recalls VALUES(?)').run(f.recalled);
  const refreshed=query('before',anchor);assert.ok(!refreshed.items.some(x=>x.id===f.hidden||x.id===f.recalled));
 }finally{f.db.close()}
});
