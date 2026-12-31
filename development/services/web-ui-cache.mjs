// Standard browser HTTP cache; immutable, deploy-time release artifacts only.
// No client updater, user data, native interception, or Service Worker.
import {readFileSync,lstatSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {routeMime,validAlias,routeCapability} from './desktop-ui-routes.mjs';
import {requirePrivateReleasePath,readPrivateReleaseFile} from './private-release-files.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const hex=/^[0-9a-f]{64}$/;
const fingerprint=/^\?sha256=([0-9a-f]{64})$/;
const immutable='private, max-age=31536000, immutable, no-transform';
const revalidate='private, no-cache, must-revalidate, no-transform';
const noStore='no-store';
const maxAsset=2*1024*1024,maxTotal=8*1024*1024,maxReleaseFile=16*1024*1024;
const maxRetained=3;
const rootRoute='/';
const isPdfVendorRoute=route=>route.startsWith('/ui/v018/vendor/pdfjs-6.5.438/');
const eligible=(cap,{phase2=false,projectExecution=false})=>cap==='base'||cap==='phase2'&&phase2||cap==='projectExecution'&&phase2&&projectExecution;
const compare=(a,b)=>a.route<b.route?-1:a.route>b.route?1:0;
function fields(obj,keys){
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length!==keys.length||!keys.every(k=>Object.hasOwn(obj,k)))
  throw Error('Invalid static release fields');
}
function parseTags(value){
 if(typeof value!=='string')return null;
 const input=value.trim();
 if(input==='*')return '*';
 const result=[];let rest=input;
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
function empty(res,status,extra={}){
 res.writeHead(status,{'Cache-Control':noStore,'X-Content-Type-Options':'nosniff',...extra});res.end();
}
function canonicalAsset(a){return {route:a.route,mime:a.mime,capability:a.capability,aliases:a.aliases.slice().sort(),sha256:a.sha256};}
function identity(sourceHtml,assets){
 return hash(JSON.stringify({schema:1,format:'importmap-v1',sourceHtml,assets:assets.slice().sort(compare).map(canonicalAsset)}));
}
// Trusted release build input: validated static registry, never arbitrary
// request paths. Exact original JS/CSS/image bytes are retained.
export function createWebUiRelease(registry){
 const sourceHtml=readFileSync(registry.resolve(rootRoute).path,'utf8');
 let assets=registry.routes.filter(r=>r.route!==rootRoute).slice().sort(compare).map(row=>{
  const bytes=readFileSync(row.path);
  return {...canonicalAsset({...row,sha256:hash(bytes)}),content:bytes.toString('base64')};
 });
 const workplace=new Map(assets.filter(a=>a.route.startsWith('/workplace/')).map(a=>[a.route,a]));
 const fingerprint=asset=>asset.route+'?sha256='+asset.sha256;
 // Give the attendance worker a cache generation derived from the complete
 // pre-rewrite attendance source bundle. Its own bytes and URL then change
 // whenever any attendance asset changes, including app-only releases.
 const workplaceBundleId=hash(JSON.stringify([...workplace].map(([route,asset])=>[route,asset.sha256])));
 const app=workplace.get('/workplace/app.js'),worker=workplace.get('/workplace/worker.js');
 const rewrite=(asset,bytes)=>{asset.content=bytes.toString('base64');asset.sha256=hash(bytes)};
 if(worker){
  const bytes=Buffer.from(worker.content,'base64').toString('utf8');
  if(!bytes.includes("const releaseId = '__DICE_ATTENDANCE_RELEASE__';"))throw Error('Attendance worker release marker missing');
  rewrite(worker,Buffer.from(bytes.replace("const releaseId = '__DICE_ATTENDANCE_RELEASE__';",`const releaseId = '${workplaceBundleId}';`)));
 }
 if(app&&worker){
  let bytes=Buffer.from(app.content,'base64').toString('utf8');
  bytes=bytes.replaceAll("'./queue.js'",JSON.stringify(fingerprint(workplace.get('/workplace/queue.js'))))
    .replaceAll("'./strings.js'",JSON.stringify(fingerprint(workplace.get('/workplace/strings.js'))))
    .replaceAll("'/workplace/worker.js'",JSON.stringify(fingerprint(worker)));
  rewrite(app,Buffer.from(bytes));
 }
 const entry=workplace.get('/workplace/index.html');
 if(entry){
  let html=Buffer.from(entry.content,'base64').toString('utf8');
  for(const name of ['app.js','styles.css']){
   const asset=workplace.get('/workplace/'+name);
   html=html.replaceAll('/workplace/'+name,fingerprint(asset));
  }
  rewrite(entry,Buffer.from(html));
 }
 assets.sort(compare);
 const release={schema:1,build:identity(sourceHtml,assets),sourceHtml,assets};
 const validated=validateRelease(release);
 versionedHtml(release,validated,1);
 if(Buffer.byteLength(JSON.stringify(release)) + 1 > maxReleaseFile)throw Error('Static release file too large');
 return release;
}
function validateRelease(release){
 fields(release,['schema','build','sourceHtml','assets']);
 if(release.schema!==1||typeof release.build!=='string'||!hex.test(release.build)||typeof release.sourceHtml!=='string'||
    Buffer.byteLength(release.sourceHtml)>maxAsset||!Array.isArray(release.assets)||release.assets.length<1||release.assets.length>300)
  throw Error('Invalid static release');
 let total=0;const assets=new Map();
 for(const a of release.assets){
  fields(a,['route','mime','capability','aliases','sha256','content']);
  if(typeof a.route!=='string'||a.route===rootRoute||a.route==='/ui/v018/livekit-client.umd.js'||
     routeMime(a.route)!==a.mime||!a.mime||a.capability!==routeCapability(a.route)||
     assets.has(a.route)||!Array.isArray(a.aliases)||a.aliases.length>4||
     new Set(a.aliases).size!==a.aliases.length||a.aliases.some(x=>!validAlias(a.route,x))||
     typeof a.sha256!=='string'||!hex.test(a.sha256)||typeof a.content!=='string'||a.content.length>Math.ceil(maxAsset/3)*4)
   throw Error('Invalid static release asset');
  const bytes=Buffer.from(a.content,'base64');
  if(!bytes.length||bytes.length>maxAsset||(total+=bytes.length)>maxTotal||
     bytes.toString('base64')!==a.content||hash(bytes)!==a.sha256)throw Error('Static release content mismatch');
  if(a.route.endsWith('.css')&&/@import\b|\burl\s*\(/i.test(bytes.toString('utf8')))throw Error('CSS dependency requires explicit build-time versioning: '+a.route);
  assets.set(a.route,{...canonicalAsset(a),bytes,etag:'"sha256-'+a.sha256+'"'});
 }
 const pdfVendorCount=[...assets.keys()].filter(isPdfVendorRoute).length;
 if(assets.size-pdfVendorCount>99||pdfVendorCount>200)throw Error('Static release route partition limit');
 if(identity(release.sourceHtml,release.assets)!==release.build)throw Error('Static release build identity mismatch');
 return assets;
}
export function readWebUiRelease(file){
 const info=lstatSync(file);if(!info.isFile()||info.size>maxReleaseFile)throw Error('Static release file too large or not a file');
 const bytes=readFileSync(file);
 if(bytes.length>maxReleaseFile)throw Error('Static release file too large');
 return parseWebUiRelease(bytes);
}
function parseWebUiRelease(bytes){
 const release=JSON.parse(bytes.toString('utf8'));const assets=validateRelease(release);versionedHtml(release,assets,1);
 return release;
}
function versionedHtml(release,assets,generation,{serverVersion=null,capabilities={phase2:true,projectExecution:true}}={}){
 // Bounded current shell HTML grammar; a new parser-dependent source shape
 // needs build validation. Do not rewrite unregistered or personalized URLs.
 const enabled=[...assets].filter(([,a])=>eligible(a.capability,capabilities));
 const versioned=Object.fromEntries(enabled.map(([route,a])=>[route,route+'?sha256='+a.sha256]));
 const source=release.sourceHtml;
 if(/\b(?:src|href)\s*=\s*\/ui\//i.test(source)||/\b(?:srcset|integrity)\s*=/i.test(source)||
    /<script\b[^>]*\btype\s*=\s*["']?importmap/i.test(source)||
    /\bid\s*=\s*["']?dice-ui-assets\b/i.test(source)||
    /<base\b|<meta\b[^>]*\bname\s*=\s*["']?dice-ui-(?:build|generation|version)\b/i.test(source))
  throw Error('Unsupported shared shell resource markup');
 let html=source.replace(/\b(src|href)\s*=\s*(["'])(\/ui\/[^"'\s]+)\2/gi,(whole,attr,quote,address)=>{
  const u=new URL(address,'https://cache-fixture.invalid'),a=assets.get(u.pathname);
  if(!a||a.capability!=='base'||u.hash||u.search&&!a.aliases.includes(address))throw Error('Unregistered HTML static reference '+address);
  return attr+'='+quote+versioned[u.pathname]+quote;
 });
 // Native import maps resolve both absolute dynamic imports and relative
 // dependencies at original pathname; query fingerprints do not change dirs.
 // A separate inert JSON map supports explicit dynamic stylesheet helpers.
 const imports=Object.fromEntries(enabled.filter(([p])=>/\.m?js$/.test(p)).map(([p])=>[p,versioned[p]]));
 const safeJson=value=>JSON.stringify(value).replaceAll('<','\\u003c');
 const map=safeJson({imports});
 const metadata='<meta name="dice-ui-build" content="'+release.build+'"><meta name="dice-ui-generation" content="'+generation+'">'+
  (serverVersion?'<meta name="dice-ui-version" content="'+serverVersion+'">':'')+
  '<script type="importmap">'+map+'</script><script type="application/json" id="dice-ui-assets">'+safeJson(versioned)+'</script>';
 const head=/<head(?:\s[^>]*)?>/i;
 const charset=/<head(?:\s[^>]*)?>\s*<meta\s+charset\s*=\s*(?:["'][^"']+["']|[^\s>]+)\s*\/?>/i;
 if(charset.test(html))html=html.replace(charset,tag=>tag+metadata);
 else if(head.test(html))html=html.replace(head,tag=>tag+metadata);
 else html=metadata+html;
 return {bytes:Buffer.from(html),importMapCspHash:"'sha256-"+createHash('sha256').update(map).digest('base64')+"'"};
}
// Each node must be configured with the SAME prepublished retained artifacts
// before rollout; no implicit filesystem scanning, pruning, or active switch.
// Include the candidate release on old nodes before switching HTML/API.
export function createWebUiCache(registry,options={}){
 return buildWebUiCache(registry,createWebUiRelease(registry),options);
}
function buildWebUiCache(registry,release,{retained=[],legacyBuild=null,generation=1,serverVersion=null,capabilities={phase2:true,projectExecution:true}}={}){
 if(!Array.isArray(retained)||retained.length>maxRetained||legacyBuild!==null&&(typeof legacyBuild!=='string'||!hex.test(legacyBuild))||
    !Number.isSafeInteger(generation)||generation<1||serverVersion!==null&&(typeof serverVersion!=='string'||!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(serverVersion)))throw Error('Invalid retained release configuration');
 const active=validateRelease(release);
 const byVersion=new Map(),routes=new Set(active.keys()),seen=new Set([release.build]);
 function add(assets){
  for(const [route,asset] of assets){
   routes.add(route);const key=route+'?sha256='+asset.sha256;
   const existing=byVersion.get(key);
   if(existing&&(existing.mime!==asset.mime||existing.capability!==asset.capability))throw Error('Inconsistent retained asset metadata');
   if(!existing)byVersion.set(key,asset);
  }
 }
 let legacy=legacyBuild===release.build?active:null;
 add(active);
 for(const old of retained){
  const assets=validateRelease(old);versionedHtml(old,assets,1);
  if(old.build===legacyBuild)legacy=assets;
  if(seen.has(old.build))continue;
  seen.add(old.build);add(assets);
 }
 if(legacyBuild!==null&&!legacy)throw Error('Legacy web build is not prepublished');
 const {bytes:htmlBytes,importMapCspHash}=versionedHtml(release,active,generation,{serverVersion,capabilities});
 return Object.freeze({
  html:()=>Buffer.from(htmlBytes),workplaceHtml:()=>{
   const asset=active.get('/workplace/index.html');
   return asset&&Buffer.from(asset.bytes);
  },build:release.build,generation,legacyBuild,importMapCspHash,
  has:route=>routes.has(route),
  digest:route=>active.get(route)?.sha256,
  serve(req,res,url,capabilities={}){
   if(!routes.has(url.pathname))return false;
   const version=fingerprint.exec(url.search);
   // A legacy document has no import map. During the initial migration,
   // its unversioned URLs must resolve to one explicitly pinned old build,
   // not silently substitute newer bytes. Current documents use hashes.
   const asset=version?byVersion.get(url.pathname+url.search):url.searchParams.has('sha256')?undefined:(legacy??active).get(url.pathname)??(isPdfVendorRoute(url.pathname)||url.pathname.startsWith('/workplace/')?active.get(url.pathname):undefined);
   // Gate all current and retained releases before any validator response.
   if(!asset||!eligible(asset.capability,capabilities)){empty(res,404);return true}
   const current=active.get(url.pathname);
   if(current&&!registry.resolve(url.pathname,capabilities)){empty(res,404);return true}
   if(!['GET','HEAD'].includes(req.method)){empty(res,405,{Allow:'GET, HEAD'});return true}
   const cacheControl=url.pathname==='/workplace/worker.js'&&!version?noStore:
    version&&asset.capability==='base'?immutable:!version&&legacy?noStore:revalidate;
   const headers={'Content-Type':asset.mime,'Cache-Control':cacheControl,ETag:asset.etag,Vary:'Accept-Encoding','X-Content-Type-Options':'nosniff',
    ...(url.pathname==='/workplace/worker.js'?{'Service-Worker-Allowed':'/workplace'}:{}),
    ...(url.pathname.startsWith('/workplace/')?{'Referrer-Policy':'no-referrer','Permissions-Policy':'geolocation=()',
      'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}:{})};
   // This endpoint serves identity bytes and requests no transformation.
   // Actual reverse proxy must honor that or generate encoding-specific ETags.
   const required=parseTags(req.headers['if-match']);
   if(req.headers['if-match']!==undefined&&(!required||!matches(required,asset.etag,false))){empty(res,412);return true}
   if(matches(parseTags(req.headers['if-none-match']),asset.etag,true)){res.writeHead(304,headers);res.end();return true}
   res.writeHead(200,{...headers,'Content-Length':asset.bytes.length});
   res.end(req.method==='HEAD'?undefined:asset.bytes);
   return true;
  }
 });
}

// The operator-owned private runtime configuration is the trust input, not a
// release signature or approval. The normal pilot entrypoint never generates
// this configuration or selects the newest artifact. Validate exact active and
// retained artifacts before the server can listen; no fallback or pruning.
export function openConfiguredWebUiCache(registry,config,options={}){
 const keys=['schema','generation','activeBuild','artifactDirectory','retainedBuilds'];
 if(config&&Object.hasOwn(config,'legacyBuild'))keys.push('legacyBuild');
 fields(config,keys);
 const legacyBuild=config.legacyBuild??null;
 const validBuild=x=>typeof x==='string'&&hex.test(x);
 if(config.schema!==1||!Number.isSafeInteger(config.generation)||config.generation<1||
    !validBuild(config.activeBuild)||!Array.isArray(config.retainedBuilds)||config.retainedBuilds.length>maxRetained||
    config.retainedBuilds.some(x=>!validBuild(x)||x===config.activeBuild)||
    new Set(config.retainedBuilds).size!==config.retainedBuilds.length||
    legacyBuild!==null&&(!validBuild(legacyBuild)||legacyBuild!==config.activeBuild&&!config.retainedBuilds.includes(legacyBuild))||
    typeof config.artifactDirectory!=='string'||!path.isAbsolute(config.artifactDirectory)||
    path.resolve(config.artifactDirectory)!==config.artifactDirectory||
    typeof process.getuid!=='function')throw Error('Invalid configured web release');
 const dir=config.artifactDirectory;
 requirePrivateReleasePath(dir,'directory');
 function open(build){
  const file=path.join(dir,build+'.json');
  const release=parseWebUiRelease(readPrivateReleaseFile(file,maxReleaseFile));
  if(release.build!==build)throw Error('Configured web artifact identity mismatch');
  return release;
 }
 const active=open(config.activeBuild);
 const retained=config.retainedBuilds.map(open);
 // Read the local source once for parity, then serve the already verified
 // immutable artifact snapshot, not a later read of mutable source files.
 if(createWebUiRelease(registry).build!==active.build)throw Error('Runtime web source differs from configured artifact');
 return buildWebUiCache(registry,active,{...options,retained,legacyBuild,generation:config.generation});
}
