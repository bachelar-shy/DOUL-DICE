// Bounded standards-based candidate, not a custom client updater.
// Immutable URLs identify exact static bytes (RFC 8246); legacy and gated
// URLs revalidate (RFC 9110/9111). Never cache HTML, API or user data here.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const fingerprint=/^\?sha256=([0-9a-f]{64})$/;
const immutable='private, max-age=31536000, immutable';
const revalidate='private, no-cache, must-revalidate';
const noStore='no-store';
const maxAsset=2*1024*1024,maxTotal=8*1024*1024;

// RFC 9110 entity-tag lists: opaque tags can contain commas. Do not split
// inside quotes, nor accidentally accept '*' mixed with other tags.
function parseTags(value){
 if(typeof value!=='string')return null;
 const input=value.trim();
 if(input==='*')return '*';
 const result=[];
 let rest=input;
 const pattern=/^(W\/)?"([\x21\x23-\x7e\x80-\xff]*)"/;
 while(rest){
  if(rest[0]===','){rest=rest.slice(1).trimStart();continue}
  const m=pattern.exec(rest);if(!m)return null;
  result.push({weak:!!m[1],tag:'"'+m[2]+'"'});
  rest=rest.slice(m[0].length).trimStart();
  if(rest&&!rest.startsWith(','))return null;
  if(result.length>128)return null;
 }
 return result.length?result:null;
}
function matches(tags,etag,weak){
 return tags==='*'||Array.isArray(tags)&&tags.some(t=>t.tag===etag&&(weak||!t.weak));
}
function empty(res,status){
 res.writeHead(status,{'Cache-Control':noStore,'X-Content-Type-Options':'nosniff'});res.end();
}

export function createWebUiCache(registry){
 const assets=new Map();
 let total=0;
 for(const row of registry.routes){
  if(row.route==='/')continue;
  const bytes=readFileSync(row.path);
  if(!bytes.length||bytes.length>maxAsset||(total+=bytes.length)>maxTotal)
   throw Error('Static cache snapshot exceeds fixture bounds');
  const digest=hash(bytes);
  assets.set(row.route,{bytes,digest,mime:row.mime,capability:row.capability,aliases:row.aliases,etag:'"sha256-'+digest+'"'});
 }
 // The current HTML has ordinary quoted src/href attributes. Restrict the
 // transformation to known static routes and declared aliases. Fail on drift
 // instead of fingerprinting arbitrary URLs or authenticated resources.
 const source=readFileSync(registry.resolve('/').path,'utf8');
 const html=source.replace(/\b(src|href)="(\/ui\/[^"\s]+)"/g,(whole,attr,address)=>{
  const url=new URL(address,'https://cache-fixture.invalid');
  const row=assets.get(url.pathname);
  if(!row||row.capability!=='base'||url.hash||
     url.search&&!row.aliases.includes(address))throw Error('Unregistered HTML static reference '+address);
  return attr+'="'+url.pathname+'?sha256='+row.digest+'"';
 });
 const htmlBytes=Buffer.from(html);
 const current=Object.freeze({
  html:()=>Buffer.from(htmlBytes),
  has:route=>assets.has(route),
  digest:route=>assets.get(route)?.digest,
  // Resolve the server capability first, before validators and any cache
  // headers. A disabled route must not return 304, even for If-None-Match:*.
  serve(req,res,url,capabilities={}){
   if(!['GET','HEAD'].includes(req.method)||!assets.has(url.pathname))return false;
   const row=registry.resolve(url.pathname,capabilities);
   if(!row){empty(res,404);return true}
   const asset=assets.get(url.pathname);
   const version=fingerprint.exec(url.search);
   // Reserve sha256 queries; never serve changed bytes under a prior immutable URL.
   if(url.searchParams.has('sha256')&&(!version||version[1]!==asset.digest)){
    empty(res,404);return true;
   }
   // Unknown legacy query parameters retain revalidation semantics. Gated
   // static code may be stored privately but must recheck availability.
   const cacheControl=version&&asset.capability==='base'?immutable:revalidate;
   const headers={'Content-Type':asset.mime,'Cache-Control':cacheControl,ETag:asset.etag,'X-Content-Type-Options':'nosniff'};
   const required=parseTags(req.headers['if-match']);
   if(required&&!matches(required,asset.etag,false)){empty(res,412);return true}
   const none=parseTags(req.headers['if-none-match']);
   if(matches(none,asset.etag,true)){res.writeHead(304,headers);res.end();return true}
   res.writeHead(200,{...headers,'Content-Length':asset.bytes.length});
   res.end(req.method==='HEAD'?undefined:asset.bytes);
   return true;
  }
 });
 return current;
}
