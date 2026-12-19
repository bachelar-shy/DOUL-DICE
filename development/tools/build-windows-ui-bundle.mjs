// Bounded research packer. The web server and this packer share one route registry.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {loadDesktopUiRoutes,routeMime,validAlias} from '../services/desktop-ui-routes.mjs';
export {routeMime,validAlias};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
export function buildBundle(developmentRoot=root) {
  const inventory=loadDesktopUiRoutes(developmentRoot);
  const seen=new Set(),aliases=new Set();
  let total=0;
  const assets=inventory.routes.slice().sort((a,b)=>a.route<b.route?-1:a.route>b.route?1:0).map(entry=>{
    const {route,mime:type}=entry;
    seen.add(route);for(const alias of entry.aliases)aliases.add(alias);
    const content=fs.readFileSync(entry.path);
    if(!content.length||content.length>2*1024*1024)throw Error('Asset size '+route);
    total+=content.length;
    return {route,mime:type,size:content.length,sha256:sha(content),aliases:entry.aliases,content:content.toString('base64')};
  });
  if (!seen.has('/')||total>8*1024*1024) throw Error('Bundle limits');
  const entry=fs.readFileSync(inventory.resolve('/').path,'utf8');
  for(const m of entry.matchAll(/\b(?:src|href)="(\/[^"]+)"/g))
    if(!seen.has(m[1])&&!aliases.has(m[1])) throw Error('Missing exact entry dependency: '+m[1]);
  const version=JSON.parse(fs.readFileSync(path.join(developmentRoot,'package.json'),'utf8')).version;
  if (!/^(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}$/.test(version)) throw Error('Expected stable source version');
  return {schema:1,version,sourceRouteSha256:inventory.sourceSha256,assets,excluded:inventory.excluded};
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const output=process.argv[2];
  if (!output) throw Error('usage: build-windows-ui-bundle.mjs OUTPUT.json');
  const bundle=buildBundle();
  fs.writeFileSync(output,JSON.stringify(bundle)+'\n',{flag:'wx'});
  console.log(JSON.stringify({version:bundle.version,assets:bundle.assets.length,bytes:bundle.assets.reduce((n,a)=>n+a.size,0),bundleSha256:sha(fs.readFileSync(output))}));
}
