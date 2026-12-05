// Local-operator first-password enrollment for an existing, enabled administrator.
// Never exposed as an HTTP route. Never resets existing passwords or grants roles.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {lstatSync,realpathSync,statSync,openSync,writeFileSync,fsyncSync,closeSync,chmodSync,unlinkSync} from 'node:fs';
import {resolve,dirname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';

const derive=promisify(scrypt);
// Keep compatible with services/identity.mjs; the fixture test verifies the real login implementation.
const options={N:32768,r:8,p:3,maxmem:64*1024*1024};
function checkAccount(db,id){
 if(db.prepare("SELECT value FROM dice_meta WHERE key='identity_only'").get()?.value!=='1')throw Error('Migrated identity database required');
 const row=db.prepare('SELECT p.role,p.enabled FROM users u JOIN employee_profiles p ON p.user_id=u.id WHERE u.id=?').get(id);
 if(row?.role!=='super_admin'||row.enabled!==1)throw Error('Existing enabled super administrator required');
 if(db.prepare('SELECT 1 FROM credentials WHERE user_id=?').get(id))throw Error('Existing password registration will not be replaced');
}
function privatePath(path,kind){
 const p=resolve(path),s=lstatSync(p);
 if(s.isSymbolicLink()||realpathSync(p)!==p||(kind==='file'?!s.isFile():!s.isDirectory())||(s.mode&0o077)||s.uid!==process.getuid())throw Error('Private local '+kind+' required');
 return p;
}
export async function registerInitialAdmin({database,user,outputDirectory}){
 if(!/^[a-z][a-z0-9_-]{2,39}$/.test(user))throw Error('Invalid account identifier');
 const file=privatePath(database,'file'),out=privatePath(outputDirectory,'directory');
 if(basename(file)!=='identity.sqlite')throw Error('Expected identity.sqlite');
 const passwordPath=resolve(out,user+'-initial-password.txt');
 const backupPath=resolve(out,'identity-before-registration.sqlite');
 const db=new DatabaseSync(file);
 let wroteSecret=false,committed=false;
 try{
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
  checkAccount(db,user);
  if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Identity database integrity check failed');
  // SQLite consistent backup; contains sensitive identity data and stays local.
  const bfd=openSync(backupPath,'wx',0o600);closeSync(bfd);
  db.prepare('VACUUM INTO ?').run(backupPath);chmodSync(backupPath,0o600);
  const password=randomBytes(24).toString('base64url');
  const salt=randomBytes(16),hash=await derive(password,salt,64,options);
  const fd=openSync(passwordPath,'wx',0o600);wroteSecret=true;
  try{writeFileSync(fd,password+'\n');fsyncSync(fd)}finally{closeSync(fd)}
  db.exec('BEGIN IMMEDIATE');
  try{
   checkAccount(db,user);
   db.prepare('INSERT INTO credentials(user_id,salt,password_hash,enabled) VALUES(?,?,?,1)').run(user,salt.toString('hex'),hash.toString('hex'));
   db.exec('COMMIT');committed=true;
  }catch(e){db.exec('ROLLBACK');throw e}
  return {status:'registered',user,passwordFile:passwordPath,backup:backupPath};
 }finally{db.close();if(wroteSecret&&!committed)unlinkSync(passwordPath)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  if(process.argv.length!==5)throw Error('Usage: node register-initial-password.mjs IDENTITY_SQLITE USER_ID PRIVATE_OUTPUT_DIRECTORY');
  const result=await registerInitialAdmin({database:process.argv[2],user:process.argv[3],outputDirectory:process.argv[4]});
  console.log(JSON.stringify(result));
 }catch(e){console.error('First-password registration failed: '+e.message);process.exitCode=1}
}
