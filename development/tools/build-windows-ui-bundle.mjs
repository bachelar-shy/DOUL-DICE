// Bounded research packer. A reviewed route inventory pins the server source.
// Production server routing remains unchanged until ADR acceptance.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const mime = new Map([['.js','text/javascript; charset=utf-8'],['.css','text/css; charset=utf-8'],['.svg','image/svg+xml'],['.png','image/png']]);
export function routeMime(route) {
  if (route === '/') return 'text/html; charset=utf-8';
  if (typeof route !== 'string' || route.trim() !== route || !/^\/ui\/(?:v018\/[a-z0-9-]+\.[a-z0-9]+|phase2\/[a-z0-9-]+\/[a-z0-9-]+\.[a-z0-9]+)$/.test(route)) return undefined;
  return mime.get(path.extname(route));
}
export function validAlias(route, alias) {
  return route !== '/' && typeof alias === 'string' && alias.trim() === alias && alias.startsWith(route+'?v=') &&
    /^[A-Za-z0-9._-]{1,64}$/.test(alias.slice(route.length+3));
}
export function buildBundle(developmentRoot=root) {
  const web = fs.realpathSync(path.join(developmentRoot,'apps/web'));
  const server = fs.readFileSync(path.join(developmentRoot,'services/server.mjs'));
  const sourceDigest=sha(server);
  const inventory=JSON.parse(fs.readFileSync(path.join(developmentRoot,'apps/desktop/windows-hybrid-fixture/desktop-ui-routes.json'),'utf8'));
  if (inventory.schema!==1 || inventory.serverSourceSha256!==sourceDigest) throw Error('Server route inventory drift: review and regenerate the pinned inventory');
  if (!Array.isArray(inventory.routes)||inventory.routes.length<1||inventory.routes.length>100) throw Error('Invalid route inventory');
  const seen=new Set(),aliases=new Set();
  let total=0;
  const assets=inventory.routes.slice().sort((a,b)=>a.route<b.route?-1:a.route>b.route?1:0).map(entry=>{
    const {route,source,mime:type}=entry;
    const expectedSource=route==='/'?'index-v018.html':route.startsWith('/ui/v018/')?route.slice('/ui/'.length):route.slice('/ui/phase2/'.length);
    if (routeMime(route)!==type||!type||source!==expectedSource||seen.has(route)) throw Error('Invalid route descriptor '+route);
    seen.add(route);
    if (!Array.isArray(entry.aliases)||entry.aliases.length>4) throw Error('Invalid alias list '+route);
    for (const alias of entry.aliases){
      if(!validAlias(route,alias)||aliases.has(alias))throw Error('Invalid/duplicate alias '+alias);
      aliases.add(alias);
    }
    const file=fs.realpathSync(path.join(web,source));
    if (!file.startsWith(web+path.sep)||!fs.statSync(file).isFile()) throw Error('Unsafe asset '+source);
    const content=fs.readFileSync(file);
    if (!content.length||content.length>2*1024*1024) throw Error('Asset size '+route);
    total+=content.length;
    return {route,mime:type,size:content.length,sha256:sha(content),aliases:entry.aliases.slice().sort(),content:content.toString('base64')};
  });
  if (!seen.has('/')||total>8*1024*1024) throw Error('Bundle limits');
  const entry=fs.readFileSync(path.join(web,'index-v018.html'),'utf8');
  for(const m of entry.matchAll(/\b(?:src|href)="(\/[^"]+)"/g))
    if(!seen.has(m[1])&&!aliases.has(m[1])) throw Error('Missing exact entry dependency: '+m[1]);
  const version=JSON.parse(fs.readFileSync(path.join(developmentRoot,'package.json'),'utf8')).version;
  if (!/^(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}$/.test(version)) throw Error('Expected stable source version');
  return {schema:1,version,sourceRouteSha256:sourceDigest,assets,excluded:inventory.excluded};
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const output=process.argv[2];
  if (!output) throw Error('usage: build-windows-ui-bundle.mjs OUTPUT.json');
  const bundle=buildBundle();
  fs.writeFileSync(output,JSON.stringify(bundle)+'\n',{flag:'wx'});
  console.log(JSON.stringify({version:bundle.version,assets:bundle.assets.length,bytes:bundle.assets.reduce((n,a)=>n+a.size,0),bundleSha256:sha(fs.readFileSync(output))}));
}
