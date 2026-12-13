import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {withIsolatedPcWebDatabase} from './pc-web-ci-db-bridge.mjs';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';

export const schemas=['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18'];
export const socket='/Users/automation/.colima/doul-ci/docker.sock';

export async function postgresReadHost({db,database},callback){
 assert.equal(process.env.DICE_QA_PG_VERSION,'17','Choose the existing PG17 CI image explicitly');
 await withIsolatedPcWebDatabase(socket,async({pool,openPool})=>{
  const version=(await pool.query('SHOW server_version')).rows[0].server_version;
  assert.match(version,/^17\./);
  for(const name of schemas){
   const path=new URL('../infra/postgres/'+name+'.sql',import.meta.url);
   await pool.query(await readFile(path,'utf8'))
  }
  // Copy only the declared synthetic workload records. Credentials and sessions stay in the fixture SQLite.
  const tables={
   users:['id','name'],
   employee_profiles:['user_id','role'],
   rooms:['id','name','kind','created_by'],
   members:['room_id','user_id'],
   messages:['seq','id','room_id','sender_id','client_id','text','created_at','reply_to']
  };
  for(const [table,columns] of Object.entries(tables)){
   const fields=columns.join(',');
   const rows=db.prepare('SELECT '+fields+' FROM '+table+(table==='messages'?' ORDER BY seq':'')).all();
   const {rowCount}=await pool.query('INSERT INTO public.'+table+'('+fields+') SELECT '+fields+' FROM jsonb_populate_recordset(NULL::public.'+table+',$1::jsonb)',[JSON.stringify(rows)]);
   assert.equal(rowCount,rows.length);
  }
  // Synthetic seed inserted explicit sequence values. Mirror real import-existing sequence advancement before write workloads.
  const seq=(await pool.query("SELECT pg_get_serial_sequence('messages','seq') AS name, (SELECT COALESCE(max(seq),0) FROM messages) AS last")).rows[0];
  await pool.query('SELECT setval($1::regclass,$2,$3)',[seq.name,Math.max(1,Number(seq.last)),Number(seq.last)>0]);
  const password=randomBytes(24).toString('hex');
  await pool.query("CREATE ROLE dice_release_measure LOGIN PASSWORD '"+password+"'");
  // Match the synthetic core runtime grants used by the integrated harness.
  await pool.query('GRANT USAGE ON SCHEMA public TO dice_release_measure; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO dice_release_measure; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO dice_release_measure');
  const runtime=openPool('dice_release_measure',password);
  const {rows:[role]}=await runtime.query('SELECT current_user AS name,rolsuper FROM pg_roles WHERE rolname=current_user');
  assert.equal(role.name,'dice_release_measure');assert.equal(role.rolsuper,false);
  db.prepare("INSERT INTO dice_meta VALUES('identity_only','1')").run();
  const dice=createDice({database,mode:'pilot',uiVersion:'v024',postgresCore:createPostgresMessages(runtime),
   postgresPasswordIdentity:true,postgresWebFixture:true,postgresDomainAdmin:true});
  try{
   const url=await dice.start();assert.equal(new URL(url).hostname,'127.0.0.1');
   await callback({url,version,verifySyntheticStressRows:async()=>Number((await pool.query("SELECT count(*) AS n FROM messages WHERE room_id=$1 AND text LIKE 'Synthetic release stress %'",['qa-work-room-0'])).rows[0].n)})
  }finally{await dice.close()}
 });
}
