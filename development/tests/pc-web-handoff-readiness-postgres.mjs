// Disposable, synthetic schema/privilege verification, local CI only.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes} from 'node:crypto';
import {stat} from 'node:fs/promises';
import {createPhase2Routes} from '../services/phase2/routes.mjs';
import {createMailTaskHandoffs} from '../services/mail/task-handoffs.mjs';
import {createMailCalendarHandoffs} from '../services/mail/calendar-handoffs.mjs';
const socket=process.argv[2];assert.ok(socket?.startsWith('/')&&socket.endsWith('/.colima/doul-ci/docker.sock')&&(await stat(socket)).isSocket());
const run=promisify(execFile),env={HOME:process.env.HOME,PATH:process.env.PATH},docker=(args,extra={})=>run('/opt/homebrew/bin/docker',['--host','unix://'+socket,...args],{env:{...env,...extra},timeout:30000}).then(r=>r.stdout.trim());
const tag='postgres:16.15-alpine3.24',image=await docker(['image','inspect',tag,'--format','{{.Id}}']);assert.match(image,/^sha256:[a-f0-9]{64}$/);
const name='dice-handoff-ready-'+randomBytes(8).toString('hex'),password=randomBytes(24).toString('hex'),runtimePassword=randomBytes(24).toString('hex');
let container;const results=[];
try{
 console.log(JSON.stringify({fixture:name,image,tag}));
 container=await docker(['run','--pull=never','--rm','-d','--name',name,'--label','purpose=dice-pc-web-handoff-readiness','--memory','384m','--cpus','1','--tmpfs','/var/lib/postgresql/data:rw,size=256m','-e','POSTGRES_PASSWORD','-e','POSTGRES_DB=dice_handoff_qa',image],{POSTGRES_PASSWORD:password});assert.match(container,/^[0-9a-f]{64}$/);
 // Connect only through the explicitly created container ID and its Unix socket.
 const psql=async(user,sql)=>docker(['exec',container,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U',user,'-d','dice_handoff_qa','-c',sql]);
 for(let i=0;;i++){try{await psql('postgres','SELECT 1');break}catch(e){if(i>=60)throw Error('Disposable PostgreSQL did not start');await new Promise(r=>setTimeout(r,250))}}
 assert.equal(await psql('postgres','SELECT current_database()'),'dice_handoff_qa');
 console.log('PostgreSQL '+await psql('postgres','SHOW server_version'));
 const pool={query:sql=>psql('postgres',sql)};
 await pool.query('CREATE ROLE dice_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS');
 // psql runs in the container; SET ROLE exercises real restricted-role grants.
 const runtime={async query(sql,params){
  assert.ok(params?.length===1&&['dice_mail.task_handoffs','dice_mail.calendar_handoffs'].includes(params[0]));
  const bound=sql.replace(/\$1\b/g,"'"+params[0]+"'");
  try{return {rows:[{ok:(await psql('postgres','SET ROLE dice_runtime; '+bound))==='t'}]}}catch(e){
   if(/permission denied/.test(String(e.stderr)))throw Object.assign(Error('Runtime permission denied'),{code:'42501'});
   throw e;
  }
 }};
 assert.equal(await psql('postgres','SET ROLE dice_runtime; SELECT current_user'),'dice_runtime');
 const noWrite=()=>{throw Error('Fixture is schema-readiness only')};const shared={mailLinks:{assertLinkedSource:noWrite},assertProjectAccess:noWrite};
 const task=createMailTaskHandoffs(runtime,{...shared,nativeTasks:{createReviewedTask:noWrite}}),calendar={ready:async()=>true,createReviewedEvent:noWrite};
 const event=createMailCalendarHandoffs(runtime,{...shared,calendar,authorizeEventSource:noWrite});
 const router=createPhase2Routes({calendar,mail:{ready:async()=>true},schemaCheck:async()=>true,mailTaskHandoffs:task,mailCalendarHandoffs:event});
 const check=async(label,taskExpected,eventExpected,routerExpected)=>{const actual=[await task.ready(),await event.ready(),await router.ready()];assert.deepEqual(actual,[taskExpected,eventExpected,routerExpected],label);results.push({label,actual});console.log('PASS '+label)};
 await check('no Mail schema',false,false,false);
 await pool.query('CREATE SCHEMA dice_mail; CREATE TABLE dice_mail.task_handoffs(id uuid PRIMARY KEY); CREATE TABLE dice_mail.calendar_handoffs(id uuid PRIMARY KEY)');
 await check('schema without runtime usage',false,false,false);
 await pool.query('GRANT USAGE ON SCHEMA dice_mail TO dice_runtime');await check('schema only, no table privileges',false,false,false);
 await pool.query('GRANT SELECT ON dice_mail.task_handoffs,dice_mail.calendar_handoffs TO dice_runtime');await check('read only, write denied',false,false,false);
 await pool.query('GRANT INSERT ON dice_mail.task_handoffs TO dice_runtime');await check('Task ready, Calendar not ready',true,false,false);
 await pool.query('GRANT INSERT ON dice_mail.calendar_handoffs TO dice_runtime');await check('both provisioned',true,true,true);
 await pool.query('REVOKE SELECT ON dice_mail.task_handoffs FROM dice_runtime');await check('Task read privilege withdrawn',false,true,false);
 await pool.query('GRANT SELECT ON dice_mail.task_handoffs TO dice_runtime');await check('grants restored',true,true,true);
 await pool.query('DROP TABLE dice_mail.calendar_handoffs');await check('Calendar migration missing',true,false,false);
 assert.equal(results.length,9);
 console.log(JSON.stringify({passed:results.length,results,scope:'Synthetic readiness schema and restricted-role permissions only; not full handoff persistence or PG17'}));
}finally{if(container){await docker(['stop','--time','3',container]);console.log('Removed disposable fixture '+name)}}
