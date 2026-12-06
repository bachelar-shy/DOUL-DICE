import {validLegacyPassword,LEGACY_PASSWORD_ERROR} from './password-policy.mjs';
import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';

const derive=promisify(scrypt);
const options={N:32768,r:8,p:3,maxmem:64*1024*1024};
const fail=(status,message)=>Object.assign(new Error(message),{status});
const digest=token=>createHash('sha256').update(token).digest('hex');
// Handles can identify sessions for administration without exporting token hashes.
const sessionHandle=hash=>digest('dice.admin.session.v1:'+hash);
const adminSessionAction='employee.sessions.revoke';
const validId=id=>typeof id==='string'&&/^[a-z][a-z0-9_-]{2,39}$/.test(id);
const validPassword=validLegacyPassword;
const demo=[{id:'minh',name:'Minh'},{id:'jiwon',name:'Jiwon'}];

export function createIdentity(db,mode,{fixturePasswords=false,oidcRegistry=null,nativeOidcRegistry=null}={}){
  if(!['fixture','pilot'].includes(mode))throw new Error('Invalid identity mode');
  db.exec(`
    CREATE TABLE IF NOT EXISTS credentials(user_id TEXT PRIMARY KEY REFERENCES users(id),salt TEXT NOT NULL,password_hash TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS auth_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL,mode TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions(user_id);
  `);
  if(oidcRegistry){
    if(mode!=='fixture'||typeof oidcRegistry.verifyProof!=='function')throw Error('OIDC registry preview is fixture only');
    db.exec('CREATE TABLE IF NOT EXISTS auth_oidc_proofs(token_hash TEXT PRIMARY KEY REFERENCES auth_sessions(token_hash) ON DELETE CASCADE,proof TEXT NOT NULL)');
  }
  if(nativeOidcRegistry){
    if(mode!=='pilot'||typeof nativeOidcRegistry.verifyProof!=='function')throw Error('Native OIDC registry requires pilot mode');
    db.exec('CREATE TABLE IF NOT EXISTS auth_native_oidc_proofs(token_hash TEXT PRIMARY KEY REFERENCES auth_sessions(token_hash) ON DELETE CASCADE,proof TEXT NOT NULL,issued_at INTEGER NOT NULL)');
  }
  const nativeOidcProofTable=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='auth_native_oidc_proofs'").get();
  const oidcProofTable=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='auth_oidc_proofs'").get();
  const attempts=new Map();
  let busy=0;
  const clearExpired=()=>{
    const now=Date.now();
    db.prepare('DELETE FROM auth_sessions WHERE expires_at<=?').run(now);
    for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
  };
  function issue(person,limit=Infinity){
    if(db.prepare('SELECT enabled FROM employee_profiles WHERE user_id=?').get(person.id)?.enabled===0)throw fail(401,'Invalid credentials');
    clearExpired();
    const active=db.prepare('SELECT COUNT(*) AS n FROM auth_sessions WHERE user_id=? AND mode=?').get(person.id,mode).n;
    if(active>=100)throw fail(429,'Too many sessions; sign out or revoke sessions');
    const token=randomBytes(32).toString('hex'), expires=Math.min(limit,Date.now()+(mode==='fixture'?3600000:86400000));
    if(!Number.isFinite(expires)||expires<=Date.now())throw fail(401,'Invalid credentials');
    db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?)').run(digest(token),person.id,expires,mode);
    return {token,user:person,expires_at:expires};
  }
  function bearer(req){
    const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if(!token)throw fail(401,'Login required');
    const hash=digest(token);
    const session=db.prepare(`SELECT s.user_id,s.expires_at FROM auth_sessions s
      LEFT JOIN credentials c ON c.user_id=s.user_id LEFT JOIN employee_profiles ep ON ep.user_id=s.user_id
      WHERE COALESCE(ep.enabled,1)=1 AND s.token_hash=? AND s.mode=? AND ((?='fixture' AND c.user_id IS NULL) OR c.enabled=1)`).get(hash,mode,mode);
    if(!session||session.expires_at<=Date.now())throw fail(401,'Login required');
    let linkProof=null;
    if(oidcProofTable){
      const row=db.prepare('SELECT proof FROM auth_oidc_proofs WHERE token_hash=?').get(hash);
      if(row){
        try{linkProof=JSON.parse(row.proof);if(oidcRegistry.verifyProof(linkProof).diceId!==session.user_id)throw Error('Invalid link');}
        catch{db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(hash);throw fail(401,'Login required')}
      }
    }
    let nativeIssuedAt=null;
    if(nativeOidcProofTable){
      const row=db.prepare('SELECT proof,issued_at FROM auth_native_oidc_proofs WHERE token_hash=?').get(hash);
      if(row){
        try{const proof=JSON.parse(row.proof);if(!nativeOidcRegistry||nativeOidcRegistry.verifyProof(proof).diceId!==session.user_id||!Number.isFinite(proof.expiresAt)||proof.expiresAt<=Date.now())throw Error('Invalid link');nativeIssuedAt=row.issued_at}
        catch{db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(hash);throw fail(401,'Login required')}
      }
    }
    return {id:session.user_id,hash,expires_at:session.expires_at,linkProof,nativeIssuedAt};
  }
  function fixtureLogin(data){
    if(mode!=='fixture')throw fail(404,'Not found');
    const person=demo.find(x=>x.id===data.user);
    if(!person)throw fail(400,'Unknown synthetic user');
    return issue(db.prepare('SELECT id,name FROM users WHERE id=?').get(person.id));
  }
  async function login(data){
    if(mode!=='pilot'&&!fixturePasswords)throw fail(404,'Not found');
    const id=typeof data.user==='string'?data.user.trim().toLowerCase():'';
    const password=data.password;
    if(!validId(id)||!validPassword(password))throw fail(401,'Invalid credentials');
    clearExpired();
    const count=attempts.get(id)||{n:0,until:Date.now()+5*60*1000};
    if(count.n>=5||busy>=4||(!attempts.has(id)&&attempts.size>=10000))throw fail(429,'Try again later');
    attempts.set(id,{n:count.n+1,until:count.until});busy++;
    try{
      const row=db.prepare('SELECT u.id,u.name,c.salt,c.password_hash,c.enabled FROM users u JOIN credentials c ON u.id=c.user_id WHERE u.id=?').get(id);
      const computed=await derive(password,row?Buffer.from(row.salt,'hex'):Buffer.alloc(16),64,options);
      const expected=row?Buffer.from(row.password_hash,'hex'):Buffer.alloc(64);
      if(!timingSafeEqual(computed,expected)||!row?.enabled)throw fail(401,'Invalid credentials');
      const current=db.prepare('SELECT enabled,password_hash FROM credentials WHERE user_id=?').get(id);
      if(!current?.enabled||current.password_hash!==row.password_hash)throw fail(401,'Invalid credentials');
      attempts.delete(id);
      return issue({id:row.id,name:row.name});
    }finally{busy--}
  }
  async function provisionBatch(accounts,authorize=()=>{},afterCreate=()=>{}){
    if(mode!=='pilot'&&!fixturePasswords)throw new Error('Password provisioning is unavailable');
    if(!Array.isArray(accounts)||!accounts.length||accounts.length>20)throw fail(400,'Invalid account batch');
    const ids=new Set();
    for(const {id,name,password} of accounts){
      if(!validId(id)||demo.some(x=>x.id===id)||ids.has(id)||typeof name!=='string'||!name.trim()||name.length>100||!validPassword(password))throw fail(400,'Invalid account fields');
      ids.add(id);
    }
    const prepared=[];
    for(const {id,name,password} of accounts){
      const salt=randomBytes(16);
      const hash=await derive(password,salt,64,options);
      prepared.push({id,name:name.trim(),salt:salt.toString('hex'),hash:hash.toString('hex')});
    }
    authorize();
    const exists=db.prepare('SELECT 1 FROM users WHERE id=?');
    const insertUser=db.prepare('INSERT INTO users(id,name) VALUES(?,?)');
    const insertCredentials=db.prepare('INSERT INTO credentials(user_id,salt,password_hash) VALUES(?,?,?)');
    const insertProfile=db.prepare('INSERT INTO employee_profiles(user_id) VALUES(?)');
    db.exec('BEGIN IMMEDIATE');
    try{
      for(const {id,name,salt,hash} of prepared){
        if(exists.get(id))throw fail(409,'Account already exists');
        insertUser.run(id,name);
        insertCredentials.run(id,salt,hash);
        insertProfile.run(id);
        afterCreate({id,name});
      }
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e}
    return prepared.map(({id,name})=>({id,name}));
  }
  async function provision(account,authorize,afterCreate){
    const [created]=await provisionBatch([account],authorize,afterCreate);
    return created;
  }
  function logout(req,all=false){
    const s=bearer(req);
    if(all)db.prepare('DELETE FROM auth_sessions WHERE user_id=? AND mode=?').run(s.id,mode);
    else db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(s.hash);
    return {ok:true};
  }
  function sessionInventory(req,actor,target=null){
    const current=bearer(req);
    if(current.id!==actor)throw fail(401,'Login required');
    const now=Date.now();
    if(target===null){
      return db.prepare(`SELECT s.user_id,COUNT(*) active_sessions,MAX(s.expires_at) latest_expiry
        FROM auth_sessions s JOIN credentials c ON c.user_id=s.user_id AND c.enabled=1
        JOIN employee_profiles p ON p.user_id=s.user_id AND p.enabled=1
        WHERE s.mode=? AND s.expires_at>? GROUP BY s.user_id`).all(mode,now);
    }
    const rows=db.prepare(`SELECT s.token_hash,s.expires_at FROM auth_sessions s
      JOIN credentials c ON c.user_id=s.user_id AND c.enabled=1
      JOIN employee_profiles p ON p.user_id=s.user_id AND p.enabled=1
      WHERE s.user_id=? AND s.mode=? AND s.expires_at>? ORDER BY s.expires_at DESC,s.token_hash`).all(target,mode,now);
    return rows.map(s=>({session_id:sessionHandle(s.token_hash),expires_at:s.expires_at,current:s.token_hash===current.hash}));
  }
  function revokeSessions(req,actor,target,handle=null){
    db.exec('BEGIN IMMEDIATE');
    try{
      const current=bearer(req);
      if(current.id!==actor)throw fail(401,'Login required');
      const now=Date.now();
      let count;
      if(handle!==null){
        const session=db.prepare(`SELECT token_hash FROM auth_sessions
          WHERE user_id=? AND mode=? AND expires_at>?`).all(target,mode,now).find(s=>sessionHandle(s.token_hash)===handle);
        if(!session)throw fail(404,'Session not found');
        if(session.token_hash===current.hash)throw fail(409,'Use sign out for the current session');
        count=Number(db.prepare('DELETE FROM auth_sessions WHERE token_hash=? AND user_id=? AND mode=?').run(session.token_hash,target,mode).changes);
      }else{
        if(current.id===target)throw fail(409,'Use sign out for your own sessions');
        count=Number(db.prepare('DELETE FROM auth_sessions WHERE user_id=? AND mode=? AND expires_at>?').run(target,mode,now).changes);
      }
      if(count)db.prepare('INSERT INTO admin_audit(actor_id,action,target_id,details,created_at) VALUES(?,?,?,?,?)')
        .run(actor,adminSessionAction,target,JSON.stringify({count,scope:handle===null?'all':'single'}),new Date().toISOString());
      db.exec('COMMIT');
      return {revoked:count};
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  // The domain database authorizes account administration. These helpers
  // are reachable only through the authenticated PG admin adapter. Staging
  // keeps credentials disabled until the domain registration commits.
  const stageAction='employee.registration.staged',activateAction='employee.registration.activated';
  const lifecycleActions=[stageAction,activateAction,'employee.password.reset','employee.access.changed'];
  function checkActor(req,actor){if(bearer(req).id!==actor)throw fail(401,'Login required')}
  function lastLifecycle(id){return db.prepare("SELECT action,details FROM admin_audit WHERE target_id=? AND action IN (?,?,?,?) ORDER BY seq DESC LIMIT 1").get(id,...lifecycleActions)}
  function localAudit(actor,action,id,details){db.prepare('INSERT INTO admin_audit(actor_id,action,target_id,details,created_at) VALUES(?,?,?,?,?)').run(actor,action,id,JSON.stringify(details),new Date().toISOString())}
  function localTx(fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
  function clearSessions(id){return Number(db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(id).changes)}
  function localAccount(id){return db.prepare('SELECT u.id,u.name,p.enabled AS profile_enabled,c.enabled AS credential_enabled FROM users u LEFT JOIN employee_profiles p ON p.user_id=u.id LEFT JOIN credentials c ON c.user_id=u.id WHERE u.id=?').get(id)}
  function lifecycleInventory(req,actor){
    checkActor(req,actor);
    const now=Date.now(),active=new Map(db.prepare('SELECT user_id,COUNT(*) active_sessions,MAX(expires_at) latest_expiry FROM auth_sessions WHERE mode=? AND expires_at>? GROUP BY user_id').all(mode,now).map(r=>[r.user_id,r]));
    return db.prepare('SELECT u.id,u.name,p.enabled AS profile_enabled,c.enabled AS credential_enabled FROM users u LEFT JOIN employee_profiles p ON p.user_id=u.id LEFT JOIN credentials c ON c.user_id=u.id ORDER BY u.id').all().map(r=>{
      const pending=lastLifecycle(r.id)?.action===stageAction;
      const ready=r.profile_enabled===1&&r.credential_enabled===1&&!pending;
      return {id:r.id,name:r.name,credential_state:r.credential_enabled==null?'missing':pending?'pending':ready?'ready':'disabled',active_sessions:ready?Number(active.get(r.id)?.active_sessions??0):0,latest_expiry:ready?active.get(r.id)?.latest_expiry??null:null}
    });
  }
  async function lifecycleHash(password){
    if(!validPassword(password))throw fail(400,LEGACY_PASSWORD_ERROR);
    if(busy>=4)throw fail(429,'Try again later');busy++;
    try{const salt=randomBytes(16);return {salt:salt.toString('hex'),hash:(await derive(password,salt,64,options)).toString('hex')}}finally{busy--}
  }
  async function stageRegistrationInternal(actor,accounts,operation,authorize,{invitation=false}={}){
    if(invitation&&(mode!=='pilot'||db.prepare("SELECT value FROM dice_meta WHERE key='identity_only'").get()?.value!=='1'))throw fail(403,'Invitation registration unavailable');
    if(mode!=='pilot'||!Array.isArray(accounts)||accounts.length<1||accounts.length>10)throw fail(400,'Invalid account batch');
    authorize();
    const prepared=[],ids=new Set();
    for(const a of accounts){
      if(!validId(a.id)||demo.some(x=>x.id===a.id)||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>80)throw fail(400,'Invalid account fields');
      ids.add(a.id);prepared.push({id:a.id,name:a.name,...await lifecycleHash(a.password)});
    }
    return localTx(()=>{
      authorize();
      // A prior failed domain commit may leave a disabled staged identity.
      // Retry only explicit registration of that ID, never a pre-existing account.
      for(const a of prepared){
        const old=localAccount(a.id);
        if(old&&(old.credential_enabled!==0||old.profile_enabled!==0||lastLifecycle(a.id)?.action!==stageAction||invitation&&JSON.parse(lastLifecycle(a.id)?.details||'{}').operation!==operation||db.prepare('SELECT 1 FROM auth_sessions WHERE user_id=? LIMIT 1').get(a.id)))throw fail(409,'Account already exists');
        if(!old){db.prepare('INSERT INTO users(id,name) VALUES(?,?)').run(a.id,a.name);db.prepare('INSERT INTO employee_profiles(user_id,enabled) VALUES(?,0)').run(a.id)}
        else db.prepare('UPDATE users SET name=? WHERE id=?').run(a.name,a.id);
        db.prepare('INSERT INTO credentials(user_id,salt,password_hash,enabled) VALUES(?,?,?,0) ON CONFLICT(user_id) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash,enabled=0').run(a.id,a.salt,a.hash);
        localAudit(actor,stageAction,a.id,{operation});
      }
      return {staged:prepared.length}
    });
  }
  async function stageRegistration(req,actor,accounts,operation){return stageRegistrationInternal(actor,accounts,operation,()=>checkActor(req,actor))}
  // These two helpers are internal to the trusted PG invitation adapter.
  // They are never called with arbitrary unauthenticated account IDs.
  async function stageInvitation(account,operation){return stageRegistrationInternal(account.id,[account],operation,()=>{},{invitation:true})}
  function activateRegistrationInternal(actor,ids,operation,authorize){
    return localTx(()=>{
      authorize();
      for(const id of ids){
        const old=localAccount(id),event=lastLifecycle(id);
        if(old?.profile_enabled!==0||old.credential_enabled!==0||event?.action!==stageAction||JSON.parse(event.details).operation!==operation)throw fail(409,'Registration requires review');
        db.prepare('UPDATE employee_profiles SET enabled=1 WHERE user_id=?').run(id);
        db.prepare('UPDATE credentials SET enabled=1 WHERE user_id=?').run(id);
        localAudit(actor,activateAction,id,{operation});
      }
      return {activated:ids.length};
    });
  }
  function activateRegistration(req,actor,ids,operation){return activateRegistrationInternal(actor,ids,operation,()=>checkActor(req,actor))}
  function activateInvitation(id,operation){
    if(mode!=='pilot'||db.prepare("SELECT value FROM dice_meta WHERE key='identity_only'").get()?.value!=='1')throw fail(403,'Invitation registration unavailable');
    return activateRegistrationInternal(id,[id],operation,()=>{})
  }
  async function resetEmployeePassword(req,actor,target,password){
    checkActor(req,actor);const prepared=await lifecycleHash(password);
    return localTx(()=>{
      checkActor(req,actor);
      const old=localAccount(target.id);
      if(!old){db.prepare('INSERT INTO users(id,name) VALUES(?,?)').run(target.id,target.name);db.prepare('INSERT INTO employee_profiles(user_id,enabled) VALUES(?,?)').run(target.id,Number(target.enabled))}
      else db.prepare('UPDATE employee_profiles SET enabled=? WHERE user_id=?').run(Number(target.enabled),target.id);
      db.prepare('INSERT INTO credentials(user_id,salt,password_hash,enabled) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash,enabled=excluded.enabled').run(target.id,prepared.salt,prepared.hash,Number(target.enabled));
      const revoked=clearSessions(target.id);localAudit(actor,'employee.password.reset',target.id,{revoked,enabled:!!target.enabled});
      attempts.delete(target.id);return {revoked,password_set:true};
    });
  }
  function setEmployeeAccess(req,actor,id,enabled){
    return localTx(()=>{
      checkActor(req,actor);
      const old=localAccount(id);
      if(enabled&&(!old||old.credential_enabled==null||lastLifecycle(id)?.action===stageAction))throw fail(409,'Set the employee password before enabling');
      const revoked=clearSessions(id);
      if(old){db.prepare('UPDATE employee_profiles SET enabled=? WHERE user_id=?').run(Number(enabled),id);db.prepare('UPDATE credentials SET enabled=? WHERE user_id=?').run(Number(enabled),id)}
      localAudit(actor,'employee.access.changed',id,{enabled,revoked});
      attempts.delete(id);return {revoked};
    });
  }
  function sessionAudit(req,actor){
    if(bearer(req).id!==actor)throw fail(401,'Login required');
    return db.prepare('SELECT seq,actor_id,action,target_id,details,created_at FROM admin_audit WHERE action IN (?,?,?,?,?) ORDER BY seq DESC LIMIT 200')
      .all(adminSessionAction,...lifecycleActions).map(r=>({...r,details:JSON.parse(r.details)}));
  }
  function issueOidcFixture({diceId,expiresAt,linkProof}={}){
    if(mode!=='fixture'||!demo.some(x=>x.id===diceId)||!Number.isFinite(expiresAt))throw fail(403,'Fixture identity unavailable');
    const person=db.prepare('SELECT id,name FROM users WHERE id=?').get(diceId);if(!person)throw fail(403,'Fixture identity unavailable');
    if(!oidcRegistry)return issue(person,expiresAt);
    const checked=oidcRegistry.verifyProof(linkProof);if(checked.diceId!==diceId)throw fail(403,'Fixture identity unavailable');
    db.exec('BEGIN IMMEDIATE');
    try{const session=issue(person,expiresAt);db.prepare('INSERT INTO auth_oidc_proofs VALUES(?,?)').run(digest(session.token),JSON.stringify(linkProof));db.exec('COMMIT');return session}
    catch(e){db.exec('ROLLBACK');throw e}
  }
  function issueNativeOidc({diceId,expiresAt,linkProof}={}){
    if(mode!=='pilot'||!nativeOidcRegistry||!Number.isFinite(expiresAt)||expiresAt<=Date.now())throw fail(403,'Native identity unavailable');
    const checked=nativeOidcRegistry.verifyProof(linkProof);if(checked.diceId!==diceId)throw fail(403,'Native identity unavailable');
    // First rollout supports only already enabled DICE accounts; never create
    // a password, account or new privilege merely from an external identity.
    return localTx(()=>{
      const row=localAccount(diceId);if(row?.profile_enabled!==1||row?.credential_enabled!==1)throw fail(403,'Native identity unavailable');
      const issuedAt=Date.now(),session=issue({id:row.id,name:row.name},expiresAt);
      db.prepare('INSERT INTO auth_native_oidc_proofs VALUES(?,?,?)').run(digest(session.token),JSON.stringify({...linkProof,expiresAt}),issuedAt);
      return session
    })
  }
  function taskIdentity(req){const s=bearer(req);return s.linkProof?oidcRegistry.verifyProof(s.linkProof,{requireTask:true}):null}
  return {fixtureLogin,issueOidcFixture,issueNativeOidc,taskIdentity,login,user:req=>bearer(req).id,sessionInfo:req=>{const s=bearer(req);return {id:s.id,expires_at:s.expires_at,...(s.nativeIssuedAt===null?{}:{issued_at:s.nativeIssuedAt})}},logout,provision,provisionBatch,sessionInventory,revokeSessions,sessionAudit,lifecycleInventory,stageRegistration,activateRegistration,stageInvitation,activateInvitation,resetEmployeePassword,setEmployeeAccess};
}
