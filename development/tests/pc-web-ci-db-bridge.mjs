// Test-only isolated PostgreSQL. No host TCP listener, no published port, no external container network.
import assert from 'node:assert/strict';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes} from 'node:crypto';
import {stat,mkdtemp,rm,chmod} from 'node:fs/promises';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {Pool} from 'pg';
export async function withIsolatedPcWebDatabase(socket,fn,{database='dice_pc_web_fixture'}={}){
 assert.ok(['dice_pc_web_fixture','dice_tasks_fixture'].includes(database),'Only disposable fixture database names');
 assert.ok(socket?.startsWith('/')&&socket.endsWith('/.colima/doul-ci/docker.sock')&&(await stat(socket)).isSocket());
 const env={PATH:'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',HOME:process.env.HOME};
 const dockerPath='/opt/homebrew/bin/docker',prefix=['--host','unix://'+socket],run=promisify(execFile);
 const docker=(args,extra={})=>run(dockerPath,[...prefix,...args],{env:{...env,...extra},timeout:40000}).then(r=>r.stdout.trim());
 const tag=process.env.DICE_QA_PG_VERSION==='17'?'postgres:17-alpine':'postgres:16.15-alpine3.24';
 const image=await docker(['image','inspect',tag,'--format','{{.Id}}']);assert.match(image,/^sha256:[a-f0-9]{64}$/);
 const name='dice-pc-link-'+randomBytes(8).toString('hex'),password=randomBytes(24).toString('hex');
 const dir=await mkdtemp('/private/tmp/dice-pc-db-');await chmod(dir,0o700);const address=join(dir,'.s.PGSQL.5432');
 let container,server;const children=new Set(),connections=new Set(),pools=new Set();
 try{
  console.log(JSON.stringify({fixture:name,image,network:'none',port:'not published'}));
  container=await docker(['run','--pull=never','--rm','-d','--name',name,'--label','purpose=dice-pc-web-cross-module','--network','none','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','-e','POSTGRES_DB='+database,image],{POSTGRES_PASSWORD:password});assert.match(container,/^[0-9a-f]{64}$/);
  assert.equal(await docker(['inspect','--format','{{.HostConfig.NetworkMode}}',container]),'none');
  assert.equal(await docker(['exec',container,'sh','-c','command -v nc'] ).then(x=>x.length>0),true);
  for(let i=0;;i++){try{await docker(['exec',container,'pg_isready','-h','127.0.0.1','-p','5432','-d',database]);break}catch(e){if(i>=60)throw Error('Isolated PostgreSQL did not start');await new Promise(r=>setTimeout(r,250))}}
  server=createServer(s=>{connections.add(s);const child=spawn(dockerPath,[...prefix,'exec','-i',container,'nc','127.0.0.1','5432'],{env,stdio:['pipe','pipe','pipe']});children.add(child);child.stderr.resume();s.pipe(child.stdin);child.stdout.pipe(s);child.stdin.on('error',()=>s.destroy());child.on('error',()=>s.destroy());child.on('close',()=>{children.delete(child);s.destroy()});s.on('error',()=>{});s.on('close',()=>{connections.delete(s);child.stdin.destroy();if(child.exitCode===null)child.kill('SIGTERM')})});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(address,resolve)});await chmod(address,0o600);
  const openPool=(user,pw,db=database)=>{const p=new Pool({host:dir,port:5432,database:db,user,password:pw,ssl:false,max:6,connectionTimeoutMillis:10000,statement_timeout:20000});p.on('error',()=>{});pools.add(p);return p};
  const pool=openPool('postgres',password);assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name,database);console.log('PostgreSQL '+(await pool.query('SHOW server_version')).rows[0].server_version+'; exact container via local Unix socket');
  await fn({pool,openPool,container,database,docker});
 }finally{
  await Promise.allSettled([...pools].map(p=>p.end()));for(const s of connections)s.destroy();for(const child of children)if(child.exitCode===null)child.kill('SIGTERM');if(server)await new Promise(r=>server.close(r));
  if(container){await docker(['stop','--time','3',container]);console.log('Removed disposable fixture '+name)}await rm(dir,{recursive:true,force:true});
 }
}
