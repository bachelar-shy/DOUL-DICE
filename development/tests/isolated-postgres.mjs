import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createServer} from 'node:net';
import {chmod,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// A disposable database with no container network and no published host port.
// PostgreSQL's wire protocol is bridged through a mode-0600 local Unix socket.
export async function startIsolatedPostgres({name,password,database='dice_mail_fixture',image='postgres:17-alpine',memory='384m',dataSize='256m'}={}){
 if(!/^dice-[a-z0-9-]{1,50}$/.test(name??'')||typeof password!=='string'||password.length<24||!(database==='dice'||/^dice_[a-z0-9_]+$/.test(database)))throw TypeError('Invalid disposable PostgreSQL fixture settings');
 const run=promisify(execFile),docker=(args,options={})=>run('docker',args,{timeout:40000,...options});
 const dir=await mkdtemp(join(tmpdir(),'dice-mail-pg-'));await chmod(dir,0o700);
 const socketPath=join(dir,'.s.PGSQL.5432'),connections=new Set(),children=new Set();let server,containerStarted=false,startAttempted=false,closed=false;
 const cleanup=async()=>{
  if(closed)return;closed=true;for(const s of connections)s.destroy();
  await Promise.allSettled([...children].map(child=>child.exitCode===null?new Promise(resolve=>{child.once('close',resolve);child.kill('SIGTERM')}):Promise.resolve()));
  if(server)await new Promise(resolve=>server.close(()=>resolve()));
  if(containerStarted)await docker(['stop','--time','3',name]).catch(()=>{});if(startAttempted)await docker(['rm','-f',name]).catch(()=>{});
  await rm(dir,{recursive:true,force:true});
 };
 try{
  startAttempted=true;await docker(['run','--pull=missing','--rm','-d','--name',name,'--label','purpose=dice-mail-internal-uat','--network','none','--memory',memory,'--cpus','1','--tmpfs','/var/lib/postgresql/data:rw,size='+dataSize,'-e','POSTGRES_PASSWORD','-e','POSTGRES_DB='+database,image],{env:{...process.env,POSTGRES_PASSWORD:password}});containerStarted=true;
  const netMode=(await docker(['inspect','--format','{{.HostConfig.NetworkMode}}',name])).stdout.trim();if(netMode!=='none')throw Error('Disposable PostgreSQL network isolation check failed');
  const hasNc=(await docker(['exec',name,'sh','-c','command -v nc'])).stdout.trim();if(!hasNc)throw Error('Disposable PostgreSQL image has no local nc bridge');
  for(let attempt=0;;attempt++){
   try{await docker(['exec',name,'pg_isready','-h','127.0.0.1','-p','5432','-d',database]);break}
   catch{if(attempt>=60)throw Error('Disposable PostgreSQL did not start');await new Promise(resolve=>setTimeout(resolve,250))}
  }
  server=createServer(socket=>{
   connections.add(socket);
   const child=spawn('docker',['exec','-i',name,'nc','127.0.0.1','5432'],{env:process.env,stdio:['pipe','pipe','ignore']});children.add(child);
   socket.pipe(child.stdin);child.stdout.pipe(socket);
   child.stdin.on('error',()=>socket.destroy());child.on('error',()=>socket.destroy());
   child.on('close',()=>{children.delete(child);socket.destroy()});socket.on('error',()=>{});
   socket.on('close',()=>{connections.delete(socket);child.stdin.destroy();if(child.exitCode===null)child.kill('SIGTERM')});
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(socketPath,resolve)});await chmod(socketPath,0o600);
  return {connectionOptions:{host:dir,port:5432,database,user:'postgres',password,ssl:false},async close(){await cleanup()}};
 }catch(error){await cleanup();throw error}
}
