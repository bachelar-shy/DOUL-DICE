import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {withIsolatedPcWebDatabase} from './pc-web-ci-db-bridge.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
const a='fixture-owner',b='fixture-replier',c='fixture-outsider',room='fixture-thread-room';
await withIsolatedPcWebDatabase(process.argv[2],async({pool,openPool})=>{
 const q=(sql,args=[])=>pool.query(sql,args),one=async(sql,args=[])=>(await q(sql,args)).rows[0];
 for(const name of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18'])await q(await readFile(new URL('../infra/postgres/'+name+'.sql',import.meta.url),'utf8'));
 const pw=randomBytes(24).toString('hex');await q("CREATE ROLE dice_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '"+pw+"'");
 await q('GRANT USAGE ON SCHEMA public TO dice_runtime;GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA public TO dice_runtime;GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO dice_runtime');
 for(const id of [a,b,c]){await q('INSERT INTO users(id,name) VALUES($1,$1)',[id]);await q('INSERT INTO employee_profiles(user_id) VALUES($1)',[id])}
 await q("INSERT INTO rooms(id,name,kind,created_by) VALUES($1,'Fixture group','group',$2)",[room,a]);
 for(const id of [a,b])await q('INSERT INTO members(room_id,user_id) VALUES($1,$2)',[room,id]);
 const epoch=async id=>(await one('SELECT epoch FROM member_epochs WHERE room_id=$1 AND user_id=$2',[room,id])).epoch;
 const ea=await epoch(a),eb=await epoch(b),core=createPostgresMessages(openPool('dice_runtime',pw));
 const root=(await core.send(room,a,{client_id:randomUUID(),text:'Fixture root',membership_epoch:ea})).message;
 const local={client_id:randomUUID(),text:'Fixture local',membership_epoch:eb};
 await core.reply(room,b,root.id,local);
 assert.equal((await one('SELECT COUNT(*)::int n FROM messages')).n,1);
 const data={client_id:randomUUID(),text:'Fixture shared',membership_epoch:eb,also_send_to_chat:true};
 const responses=await Promise.all(Array.from({length:4},()=>core.reply(room,b,root.id,data)));
 const id=responses[0].reply.id;assert.ok(responses.every(x=>x.reply.id===id));assert.equal(responses.filter(x=>!x.replayed).length,1);
 const main=await one('SELECT * FROM messages WHERE id=$1',[id]);assert.equal(main.text,data.text);assert.equal(main.sender_id,b);assert.equal(main.reply_to,root.id);
 assert.equal((await one('SELECT COUNT(*)::int n FROM room_events WHERE message_id=$1',[id])).n,1);
 assert.equal((await one('SELECT COUNT(*)::int n FROM attachment_inventory WHERE message_id=$1',[id])).n,1);
 await assert.rejects(core.reply(room,b,root.id,{...data,also_send_to_chat:false}),{status:409});
 await assert.rejects(core.reply(room,b,root.id,{...data,client_id:randomUUID(),also_send_to_chat:null}),{status:400});
 await assert.rejects(core.reply(room,c,root.id,data),{status:403});
 await q('INSERT INTO group_policies(room_id,restrict_sharing) VALUES($1,1)',[room]);
 await assert.rejects(core.reply(room,b,root.id,{...data,client_id:randomUUID()}),{status:403});
 await q('UPDATE group_policies SET restrict_sharing=0 WHERE room_id=$1',[room]);
 await q("CREATE FUNCTION fail_share() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic failure'; END $$");
 await q('CREATE TRIGGER fail_share BEFORE INSERT ON attachment_inventory FOR EACH ROW EXECUTE FUNCTION fail_share()');
 const failed={...data,client_id:randomUUID(),text:'Rollback fixture'};
 try{await assert.rejects(core.reply(room,b,root.id,failed));assert.equal((await one('SELECT COUNT(*)::int n FROM thread_replies WHERE client_id=$1',[failed.client_id])).n,0);assert.equal((await one('SELECT COUNT(*)::int n FROM messages WHERE text=$1',[failed.text])).n,0)}
 finally{await q('DROP TRIGGER fail_share ON attachment_inventory');await q('DROP FUNCTION fail_share()')}
 await core.hide(room,a,id);
 assert.equal((await core.thread(room,a,root.id)).replies.some(r=>r.id===id),false);
 assert.equal((await core.thread(room,b,root.id)).replies.some(r=>r.id===id),true);
 await q('INSERT INTO message_recalls(message_id,recalled_at) VALUES($1,$2)',[id,new Date().toISOString()]);
 assert.equal((await core.thread(room,b,root.id)).replies.some(r=>r.id===id),false);
 await assert.rejects(core.reply(room,b,root.id,data),{status:409});
 console.log('THREAD_SHARE_PG_OK: explicit consent, concurrent replay, transaction rollback, permissions, visibility, recall');
});
