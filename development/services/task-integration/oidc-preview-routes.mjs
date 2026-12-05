import {randomBytes,createHash} from 'node:crypto';
const token=()=>randomBytes(32).toString('base64url');
const digest=v=>createHash('sha256').update(v).digest('base64url');
const invalid=()=>Object.assign(Error('OIDC authentication failed'),{status:401});
const cookie=(name,value,age)=>`${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}`;
function readCookie(req,name){const values=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));if(values.length!==1)return null;const value=values[0].slice(name.length+1);return /^[A-Za-z0-9_-]{43}$/.test(value)?value:null}
// Loopback fixture only. Real TLS cookies, provider revocation and persistent
// realm mappings must be implemented and tested before production enablement.
export function createOidcPreviewRoutes({factory,issue}){
 const adapters=new Map(),exchanges=new Map();
 function redirect(res,location,cookies=[]){res.writeHead(303,{'Location':location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':cookies});res.end()}
 function prune(){for(const [k,v] of exchanges)if(v.expires<=Date.now())exchanges.delete(k)}
 return async ({req,res,url,method,body,json})=>{
  if(!['/auth/oidc-preview/start','/auth/oidc-preview/callback','/api/auth/oidc-preview/session'].includes(url.pathname))return false;
  const bindingName='dice_oidc_preview_binding',exchangeName='dice_oidc_preview_exchange';prune();
  const origin='http://'+req.headers.host;let adapter=adapters.get(origin);
  if(!adapter){adapter=factory({redirectUri:origin+'/auth/oidc-preview/callback'});adapters.set(origin,adapter)}
  if(method==='GET'&&url.pathname==='/auth/oidc-preview/start'){
   const binding=token(),flow=await adapter.begin(binding);redirect(res,flow.url,[cookie(bindingName,binding,300),cookie(exchangeName,'',0)]);return true;
  }
  if(method==='GET'&&url.pathname==='/auth/oidc-preview/callback'){
   const binding=readCookie(req,bindingName);if(!binding||url.searchParams.getAll('state').length!==1||url.searchParams.getAll('code').length!==1)throw invalid();
   const verified=await adapter.finish({binding,state:url.searchParams.get('state'),code:url.searchParams.get('code')});
   if(exchanges.size>=128)throw Object.assign(Error('OIDC preview busy'),{status:503});const exchange=token();exchanges.set(digest(exchange),{binding:digest(binding),verified,expires:Math.min(Date.now()+60000,verified.expiresAt)});
   redirect(res,'/?oidc_preview=1',[cookie(exchangeName,exchange,60)]);return true;
  }
  if(method==='POST'&&url.pathname==='/api/auth/oidc-preview/session'){
   await body(req,1024);const binding=readCookie(req,bindingName),exchange=readCookie(req,exchangeName);if(!binding||!exchange)throw invalid();const key=digest(exchange),entry=exchanges.get(key);if(!entry||entry.expires<=Date.now()||entry.binding!==digest(binding))throw invalid();exchanges.delete(key);
   const result=issue(entry.verified);res.setHeader('Set-Cookie',[cookie(bindingName,'',0),cookie(exchangeName,'',0)]);res.setHeader('Referrer-Policy','no-referrer');json(res,200,result);return true;
  }
  throw Object.assign(Error('Method not allowed'),{status:405});
 };
}
