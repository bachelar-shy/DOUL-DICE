// Authoritative static resource registry for the shared v018+ web shell.
// Both the web server and the bounded Windows UI packer consume it.
// The registry contains static routes only; it grants no API permissions.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mime=new Map([['.html','text/html; charset=utf-8'],['.js','text/javascript; charset=utf-8'],['.mjs','text/javascript; charset=utf-8'],['.css','text/css; charset=utf-8'],['.svg','image/svg+xml'],['.png','image/png'],['.bcmap','application/octet-stream'],['.pfb','application/octet-stream'],['.ttf','application/octet-stream'],['.wasm','application/wasm']]);
export function routeMime(route){
 if(route==='/')return 'text/html; charset=utf-8';
 if(typeof route!=='string'||route.trim()!==route||!(/^\/ui\/(?:v018\/[a-z0-9-]+\.[a-z0-9]+|v018\/vendor\/pdfjs-6\.5\.438\/(?:build\/(?:pdf|pdf\.worker)\.min\.mjs|cmaps\/[A-Za-z0-9-]+\.bcmap|standard_fonts\/[A-Za-z0-9_-]+\.(?:pfb|ttf)|wasm\/(?:jbig2|openjpeg|qcms_bg)\.wasm)|phase2\/[a-z0-9-]+\/[a-z0-9-]+\.[a-z0-9]+)$/.test(route)||/^\/workplace\/(?:index\.html|app\.js|strings\.js|queue\.js|styles\.css|worker\.js)$/.test(route)))return undefined;
 return mime.get(path.extname(route));
}
export const routeCapability=route=>route.startsWith('/ui/phase2/project-execution/')?'projectExecution':route.startsWith('/ui/phase2/')?'phase2':'base';
export function validAlias(route,alias){
 return route!=='/'&&typeof alias==='string'&&alias.trim()===alias&&alias.startsWith(route+'?v=')&&/^[A-Za-z0-9._-]{1,64}$/.test(alias.slice(route.length+3));
}
function fields(value,expected){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==expected.length||!expected.every(k=>Object.hasOwn(value,k)))throw Error('Invalid shared route registry fields');
}
export function loadDesktopUiRoutes(developmentRoot=root){
 const web=fs.realpathSync(path.join(developmentRoot,'apps/web'));
 const bytes=fs.readFileSync(path.join(web,'desktop-ui-routes.json'));
 const data=JSON.parse(bytes);
 fields(data,['schema','routes','excluded']);
 if(data.schema!==2||!Array.isArray(data.routes)||data.routes.length<1||data.routes.length>300||
    !Array.isArray(data.excluded)||data.excluded.some(v=>typeof v!=='string'))throw Error('Invalid shared route registry');
 const seen=new Set(),aliases=new Set();
 const workplaceRoutes=fs.existsSync(path.join(web,'attendance'))?['index.html','app.js','strings.js','queue.js','styles.css','worker.js'].map(name=>({
  route:'/workplace/'+name,source:'attendance/'+name,mime:routeMime('/workplace/'+name),aliases:[],capability:'base'
 })):[];
 const routeEntries=[...data.routes,...workplaceRoutes];
 const routes=routeEntries.map(entry=>{
  fields(entry,['route','source','mime','aliases','capability']);
  const {route,source,mime:type,capability}=entry;
  if(!type||routeMime(route)!==type||seen.has(route)||route==='/ui/v018/livekit-client.umd.js')throw Error('Invalid or duplicate shared route: '+route);
  const expectedSource=route==='/'?'index-v018.html':route.startsWith('/workplace/')?'attendance/'+route.slice('/workplace/'.length):route.startsWith('/ui/v018/vendor/pdfjs-6.5.438/')?'v018/pdfjs/'+route.slice('/ui/v018/vendor/pdfjs-6.5.438/'.length):route.startsWith('/ui/v018/')?route.slice('/ui/'.length):route.slice('/ui/phase2/'.length);
  const required=routeCapability(route);
  if(source!==expectedSource||capability!==required)throw Error('Invalid shared route source or capability: '+route);
  seen.add(route);
  if(!Array.isArray(entry.aliases)||entry.aliases.length>4)throw Error('Invalid shared alias list: '+route);
  for(const alias of entry.aliases){
   if(!validAlias(route,alias)||aliases.has(alias))throw Error('Invalid/duplicate alias: '+alias);
   aliases.add(alias);
  }
  const file=fs.realpathSync(path.join(web,source));
  if(!file.startsWith(web+path.sep)||!fs.statSync(file).isFile())throw Error('Unsafe shared asset: '+source);
  return Object.freeze({...entry,aliases:Object.freeze(entry.aliases.slice().sort()),path:file});
 });
 const pdfVendorCount=routes.filter(a=>a.route.startsWith('/ui/v018/vendor/pdfjs-6.5.438/')).length;
 if(routes.length-pdfVendorCount>100||pdfVendorCount>200)throw Error('Shared route partition limit');
 if(!seen.has('/'))throw Error('Shared root document missing');
 const byRoute=new Map(routes.map(a=>[a.route,a]));
 return Object.freeze({routes:Object.freeze(routes),sourceSha256:createHash('sha256').update(bytes).digest('hex'),
  excluded:Object.freeze(data.excluded.slice()),
  resolve(route,{phase2=false,projectExecution=false}={}){
   const asset=byRoute.get(route);
   if(!asset)return undefined;
   if(asset.capability==='phase2'&&!phase2||asset.capability==='projectExecution'&&!(phase2&&projectExecution))return undefined;
   return asset;
  }});
}
