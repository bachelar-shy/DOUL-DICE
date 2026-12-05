import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,chmod,readFile,stat,mkdir,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {registerInitialAdmin} from '../infra/register-initial-password.mjs';
import {createIdentity} from '../services/identity.mjs';

test('local first password registration permits only a previously unregistered enabled super admin and works with normal login',async()=>{
 const dir=await mkdtemp(join(await realpath(tmpdir()),'dice-first-admin-'));
 const database=join(dir,'identity.sqlite'),outputDirectory=join(dir,'out');
 let db;
 try{
  await chmod(dir,0o700);await mkdir(outputDirectory,{mode:0o700});
  db=new DatabaseSync(database);await chmod(database,0o600);
  db.exec(`CREATE TABLE dice_meta(key TEXT PRIMARY KEY,value TEXT); INSERT INTO dice_meta VALUES('identity_only','1');
   CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT); INSERT INTO users VALUES('minh','Minh'),('regular','Regular'),('disabled','Disabled');
   CREATE TABLE employee_profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),role TEXT,enabled INTEGER); INSERT INTO employee_profiles VALUES('minh','super_admin',1),('regular','member',1),('disabled','super_admin',0);`);
  createIdentity(db,'pilot');
  await assert.rejects(registerInitialAdmin({database,user:'regular',outputDirectory}),/enabled super administrator/);
  await assert.rejects(registerInitialAdmin({database,user:'disabled',outputDirectory}),/enabled super administrator/);
  const result=await registerInitialAdmin({database,user:'minh',outputDirectory});
  const password=(await readFile(result.passwordFile,'utf8')).trim();
  assert.equal((await stat(result.passwordFile)).mode&0o777,0o600);
  assert.ok(password.length>=12);
  const identity=createIdentity(db,'pilot');
  const signed=await identity.login({user:'minh',password});
  assert.equal(signed.user.id,'minh');
  identity.logout({headers:{authorization:'Bearer '+signed.token}});
  await assert.rejects(registerInitialAdmin({database,user:'minh',outputDirectory}),/will not be replaced/);
  assert.equal(db.prepare('SELECT count(*) n FROM credentials').get().n,1);
  assert.equal(db.prepare("SELECT role FROM employee_profiles WHERE user_id='minh'").get().role,'super_admin');
  assert.ok((await stat(result.backup)).size>0);
 }finally{db?.close();await rm(dir,{recursive:true,force:true})}
});
