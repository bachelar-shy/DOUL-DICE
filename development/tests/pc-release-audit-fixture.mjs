import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {createDice} from '../services/server.mjs';
import {createAdmin} from '../services/admin.mjs';
import {createIdentity} from '../services/identity.mjs';
import {createRooms} from '../services/rooms.mjs';
import {createSocial} from '../services/social.mjs';
import {createUiQueries} from '../services/ui-queries.mjs';

export const searchTerm='fixture-report';
export const privateRoom='qa-private';
export const commonRoom='qa-work-room-0';
export const roles=['super_admin','org_admin','it_admin','auditor','member'];
export const bearer=token=>({headers:{authorization:'Bearer '+token}});
export const openDatabase=file=>new DatabaseSync(file,{timeout:1000});

export function components(db){
 const identity=createIdentity(db,'pilot'),admin=createAdmin(db,'pilot'),rooms=createRooms(db,'pilot');
 const social=createSocial(db,rooms),query=createUiQueries(db,rooms,social.project);
 return {identity,admin,rooms,query}
}

export async function fixture(users,work,callback){
 assert.ok(users===5||users===30);
 assert.ok(work===2||work===200);
 const dir=await mkdtemp(join(tmpdir(),'dice-pc-audit-')),database=join(dir,'synthetic.sqlite');
 const password=randomBytes(18).toString('hex');
 const accounts=Array.from({length:users},(_,i)=>({
  id:'qa-'+String(i+1).padStart(2,'0'),name:'QA '+String(i+1).padStart(2,'0'),password
 }));
 let dice,db;
 try{
  dice=createDice({database,mode:'pilot',uiVersion:'v024'});
  for(let i=0;i<users;i+=15)await dice.provisionBatch(accounts.slice(i,i+15));
  db=openDatabase(database);
  seed(db,accounts,work);
  return await callback({dice,db,database,accounts,password})
 }finally{
  try{db?.close();await dice?.close()}
  finally{await rm(dir,{recursive:true,force:true});console.log('FIXTURE_CLEANED synthetic SQLite and temporary assets')}
 }
}

function seed(db,accounts,work){
 const room=db.prepare("INSERT INTO rooms(id,name,kind,created_by) VALUES(?,?,'group',?)");
 const member=db.prepare('INSERT INTO members(room_id,user_id) VALUES(?,?)');
 const message=db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES(?,?,?,?,?,?)');
 const first=accounts[0];
 db.exec('BEGIN IMMEDIATE');
 try{
  for(const [i,role] of roles.entries())db.prepare('UPDATE employee_profiles SET role=? WHERE user_id=?').run(role,accounts[i].id);
  for(let i=0;i<6;i++){
   const id='qa-work-room-'+i;room.run(id,'QA work room '+i,first.id);
   for(const [j,a] of accounts.entries())if(i===0||j%2===i%2)member.run(id,a.id);
   for(let j=0;j<work;j++){
    const sender=accounts[(i?i%2:0)];
    message.run(randomUUID(),id,sender.id,randomUUID(),searchTerm+' '+i+' '+j+' · '+'Synthetic read workload '.repeat(6),'2026-12-12T12:00:00Z')
   }
  }
  const owner=accounts.at(-1);
  room.run(privateRoom,'QA private room',owner.id);member.run(privateRoom,owner.id);
  message.run(randomUUID(),privateRoom,owner.id,randomUUID(),searchTerm+' private fixture only','2026-12-12T12:00:00Z');
  db.exec('COMMIT')
 }catch(error){db.exec('ROLLBACK');throw error}
}
