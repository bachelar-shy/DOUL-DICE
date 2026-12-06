import {randomBytes,createHash} from 'node:crypto';
import {createOidcLogin} from './oidc-login.mjs';
import {createOidcAssurance} from './oidc-assurance.mjs';
const secret=()=>randomBytes(32).toString('base64url');
const digest=v=>createHash('sha256').update(v).digest('base64url');
const invalid=()=>Object.assign(Error('OIDC authentication failed'),{status:401});
const unavailable=()=>Object.assign(Error('OIDC provider unavailable'),{status:503});
const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const bindingName='__Host-dice-oidc-binding',exchangeName='__Host-dice-oidc-exchange';
const cookie=(name,value,age)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
function readCookie(req,name){const entries=String(req.headers.cookie||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(name+'='));const v=entries.length===1?entries[0].slice(name.length+1):null;return valid(v)?v:null}
export function createNativeOidcProvider({publicOrigin,issuer,clientId,registry,acceptedAcr,requiredMethods,maxAgeSeconds=300,fetcher=fetch}={}){
 const origin=new URL(publicOrigin);
 if(origin.protocol!=='https:'||origin.origin!==publicOrigin||origin.username||origin.password||!registry||typeof registry.resolveProof!=='function'||typeof registry.verifyProof!=='function')throw TypeError('Invalid native OIDC provider configuration');
 if(!Array.isArray(requiredMethods)||requiredMethods.length===0)throw TypeError('Explicit provider assurance methods required');
 const assurance=createOidcAssurance({issuer,acceptedAcr,requiredMethods,maxAgeSeconds});
 const adapter=createOidcLogin({issuer,clientId,redirectUri:publicOrigin+'/auth/doul/callback',links:registry,assurance,fetcher});
 return Object.freeze({publicOrigin,registry,adapter})
}
// Native pilot only. Fixed trusted HTTPS origin; no request Host-derived
// redirect URI, no account ID from browser, no refresh or long-lived ID token.
export function createNativeOidcRoutes({provider,issue,clock=Date.now}={}){
 if(!provider||typeof issue!=='function'||typeof provider.adapter?.begin!=='function'||typeof provider.adapter?.finish!=='function')throw TypeError('Invalid native OIDC route configuration');
 const exchanges=new Map();
 const redirect=(res,location,cookies)=>{res.writeHead(303,{'Location':location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':cookies});res.end()};
 const prune=()=>{for(const [k,v] of exchanges)if(v.expires<=clock())exchanges.delete(k)};
 return async ({req,res,url,method,body,json})=>{
  if(!['/auth/doul/start','/auth/doul/callback','/api/auth/doul/session'].includes(url.pathname))return false;
  prune();
  if(method==='GET'&&url.pathname==='/auth/doul/start'){
   const binding=secret(),flow=await provider.adapter.begin(binding);
   redirect(res,flow.url,[cookie(bindingName,binding,300),cookie(exchangeName,'',0)]);return true
  }
  if(method==='GET'&&url.pathname==='/auth/doul/callback'){
   const binding=readCookie(req,bindingName);
   if(!binding||url.searchParams.getAll('state').length!==1||url.searchParams.getAll('code').length!==1)throw invalid();
   const verified=await provider.adapter.finish({binding,state:url.searchParams.get('state'),code:url.searchParams.get('code')});
   if(!verified?.linkProof||!Number.isFinite(verified.expiresAt)||verified.expiresAt<=clock())throw invalid();
   if(exchanges.size>=128)throw unavailable();
   const exchange=secret();exchanges.set(digest(exchange),{binding:digest(binding),verified,expires:Math.min(clock()+60000,verified.expiresAt)});
   redirect(res,'/?doul_sso=1',[cookie(exchangeName,exchange,60)]);return true
  }
  if(method==='POST'&&url.pathname==='/api/auth/doul/session'){
   const data=await body(req,1024);if(!data||Object.keys(data).length)throw invalid();
   const binding=readCookie(req,bindingName),exchange=readCookie(req,exchangeName);if(!binding||!exchange)throw invalid();
   const key=digest(exchange),entry=exchanges.get(key);
   if(!entry||entry.expires<=clock()||entry.binding!==digest(binding))throw invalid();exchanges.delete(key);
   const result=await issue(entry.verified);res.setHeader('Set-Cookie',[cookie(bindingName,'',0),cookie(exchangeName,'',0)]);res.setHeader('Referrer-Policy','no-referrer');json(res,200,result);return true
  }
  throw Object.assign(Error('Method not allowed'),{status:405})
 }
}
