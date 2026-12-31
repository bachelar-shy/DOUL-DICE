import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { execute, LeaveError, read, readApprovedAbsences, workplaceToday } from './domain.mjs';

const HOME = '/workplace/leave';
const API = '/api/workplace/leave';
const assets = new Map([
  [HOME, ['index.html','text/html']],
  [HOME+'/ui.mjs', ['ui.mjs','text/javascript']],
  [HOME+'/i18n.mjs', ['i18n.mjs','text/javascript']],
  [HOME+'/style.css', ['style.css','text/css']],
]);
const operations = new Map([
  ['GET /self','self'], ['GET /review','review'], ['GET /team','team'], ['GET /admin','admin'],
  ['POST /preview','preview'], ['POST /draft','draft'], ['POST /submit','submit'],
  ['POST /withdraw','withdraw'], ['POST /request-cancel','requestCancel'],
  ['POST /approve','approve'], ['POST /reject','reject'], ['POST /return','return'],
  ['POST /grant','grant'], ['POST /accrual','accrual'], ['POST /carryover','carryover'],
]);
const headers = {
  'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
};
function reply(status, payload, media='application/json') {
  return new Response(media==='application/json'?JSON.stringify(payload):payload,
    { status, headers:{...headers,'content-type':media+'; charset=utf-8'} });
}
function equal(a,b) {
  if (typeof a!=='string' || typeof b!=='string' || !a || !b || a.length>256 || b.length>256) return false;
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
async function boundedJSON(req) {
  if (req.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')
    throw new LeaveError('json_required',415);
  if (Number(req.headers.get('content-length'))>16_384) throw new LeaveError('request_too_large',413);
  let size=0;
  const chunks=[];
  const reader=req.body?.getReader();
  try {
    if (reader) for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>16_384) {
        await reader.cancel();
        throw new LeaveError('request_too_large',413);
      }
      chunks.push(value);
    }
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
    if (!data || typeof data!=='object' || Array.isArray(data)) throw new LeaveError('invalid_json');
    return data;
  } catch (error) {
    if (error instanceof LeaveError) throw error;
    throw new LeaveError('invalid_json');
  } finally {
    reader?.releaseLock();
  }
}
function checkSession(session, now) {
  if (!session || typeof session.actor!=='string' || typeof session.tenant!=='string' ||
      !Number.isFinite(session.expiresAt) || session.expiresAt <= now().valueOf())
    throw new LeaveError('sign_in_required',401);
}

// authenticate authenticates the existing DICE session and supplies a tenant, actor, expiry and CSRF token.
// The module derives all write authority from current Leave membership inside the store transaction.
export function createLeaveHandler({enabled=false, store, authenticate, origin, publicAssets=false, now=()=>new Date()}={}) {
  if (enabled===true && (!store || typeof authenticate!=='function' || !origin ||
      new URL(origin).origin!==origin || !/^https?:\/\//.test(origin)))
    throw new TypeError('configured store, DICE session verifier and exact origin required');
  return async function handle(req) {
    const url=new URL(req.url);
    const path=url.pathname===HOME+'/'?HOME:url.pathname;
    if (path!==HOME && !path.startsWith(HOME+'/') && path!==API && !path.startsWith(API+'/')) return null;
    if (enabled!==true) return reply(404,{error:'not_found'});
    try {
      const asset=assets.get(path);
      if (asset && req.method==='GET') {
        if (url.search) throw new LeaveError('invalid_query');
        if (!publicAssets) {
          const session=await authenticate(req);
          checkSession(session,now);
          await store.read(session.tenant,state=>read(state,session.actor,'self',{},workplaceToday(now())));
        }
        return reply(200,await readFile(new URL('../web/'+asset[0],import.meta.url)),asset[1]);
      }
      const session=await authenticate(req);
      checkSession(session,now);
      const mode=operations.get(req.method+' '+path.slice(API.length));
      if (!path.startsWith(API+'/') || !mode) return reply(404,{error:'not_found'});
      if (req.method==='GET') {
        const allowed=mode==='team'?['from','to']:mode==='admin'?['employee']:[];
        for (const k of url.searchParams.keys())
          if (!allowed.includes(k) || url.searchParams.getAll(k).length!==1) throw new LeaveError('invalid_query');
        const result=await store.read(session.tenant,state=>read(state,session.actor,mode,
          Object.fromEntries(url.searchParams),workplaceToday(now())));
        return reply(200,mode==='self'?{...result,csrf:session.csrf}:result);
      }
      if (url.search) throw new LeaveError('invalid_query');
      if (req.headers.get('origin')!==origin || !equal(req.headers.get('x-dice-csrf'),session.csrf))
        throw new LeaveError('origin_or_csrf',403);
      const input=await boundedJSON(req);
      const current=await authenticate(req);
      checkSession(current,now);
      if (session.actor!==current.actor || session.tenant!==current.tenant ||
          !equal(session.csrf,current.csrf)) throw new LeaveError('sign_in_required',401);
      if (mode==='preview') return reply(200,await store.read(session.tenant,state=>
        read(state,session.actor,'preview',input,workplaceToday(now()))));
      const result=await store.write(session.tenant,state=>{
        checkSession(current,now);
        return execute(state,session.actor,mode,input,req.headers.get('idempotency-key'),workplaceToday(now()));
      });
      return reply(200,result);
    } catch (error) {
      if (error instanceof LeaveError) return reply(error.status,{error:error.message,details:error.data});
      return reply(503,{error:'service_unavailable'});
    }
  };
}

// No public integration route. The host must authorize the account and date range before calling.
export function createAttendanceLeaveReader({enabled=false,store,allowRead}) {
  return async function readAbsences(context, {tenant,employee,from,to}) {
    if (enabled!==true || !allowRead || await allowRead(context,{tenant,employee,from,to})!==true)
      throw new LeaveError('forbidden',403);
    return store.read(tenant,state=>readApprovedAbsences(state,employee,from,to));
  };
}
