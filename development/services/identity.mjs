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
const validPassword=p=>typeof p==='string'&&p.length>=12&&Buffer.byteLength(p,'utf8')<=256;
const demo=[{id:'minh',name:'Minh'},{id:'jiwon',name:'Jiwon'}];

export function createIdentity(db,mode,{fixturePasswords=false}={}){
  if(!['fixture','pilot'].includes(mode))throw new Error('Invalid identity mode');
  db.exec(`
    CREATE TABLE IF NOT EXISTS credentials(user_id TEXT PRIMARY KEY REFERENCES users(id),salt TEXT NOT NULL,password_hash TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS auth_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL,mode TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions(user_id);
  `);
  const attempts=new Map();
  let busy=0;
  const clearExpired=()=>{
    const now=Date.now();
    db.prepare('DELETE FROM auth_sessions WHERE expires_at<=?').run(now);
    for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
  };
  function issue(person){
    if(db.prepare('SELECT enabled FROM employee_profiles WHERE user_id=?').get(person.id)?.enabled===0)throw fail(401,'Invalid credentials');
    clearExpired();
    const active=db.prepare('SELECT COUNT(*) AS n FROM auth_sessions WHERE user_id=? AND mode=?').get(person.id,mode).n;
    if(active>=100)throw fail(429,'Too many sessions; sign out or revoke sessions');
    const token=randomBytes(32).toString('hex'), expires=Date.now()+(mode==='fixture'?3600000:86400000);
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
    return {id:session.user_id,hash};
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
  function sessionAudit(req,actor){
    if(bearer(req).id!==actor)throw fail(401,'Login required');
    return db.prepare('SELECT seq,actor_id,action,target_id,details,created_at FROM admin_audit WHERE action=? ORDER BY seq DESC LIMIT 200')
      .all(adminSessionAction).map(r=>({...r,details:JSON.parse(r.details)}));
  }
  return {fixtureLogin,login,user:req=>bearer(req).id,logout,provision,provisionBatch,sessionInventory,revokeSessions,sessionAudit};
}
