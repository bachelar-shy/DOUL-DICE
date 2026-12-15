// Bounded research packer. Source bytes are reused, not rewritten.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const mime = new Map([['.html','text/html; charset=utf-8'],['.js','text/javascript; charset=utf-8'],['.css','text/css; charset=utf-8'],['.svg','image/svg+xml'],['.png','image/png']]);
function literals(value) {
  const parts = value.split(',').map(s=>s.trim());
  if (!parts.length || parts.some(s=>!/^'[a-z0-9-]+(?:\/[a-z0-9-]+)*\.[a-z0-9]+'$/i.test(s))) throw Error('Static route declaration changed; review before packaging');
  return parts.map(s=>s.slice(1,-1));
}
export function buildBundle(developmentRoot=root) {
  const web = fs.realpathSync(path.join(developmentRoot,'apps/web'));
  const server = fs.readFileSync(path.join(developmentRoot,'services/server.mjs'));
  const source = server.toString('utf8');
  if (!source.includes("syncChatList?'v018':uiVersion")) throw Error('Review current web entry route');
  const groups = [...source.matchAll(/for\(const name of \[([^\n]*?)\]\)assets\.set\('\/ui\/v018\/'\+name/g)];
  if (!groups.length) throw Error('No desktop static routes found');
  const phase = source.match(/if\(method==='GET'&&url\.pathname\.startsWith\('\/ui\/phase2\/'\)\)\{([\s\S]*?)\n      \}/)?.[1];
  const base = phase?.match(/allowed=\[([^\]]*)\]/)?.[1];
  const project = phase?.match(/allowed\.push\(([^)]*)\)/)?.[1];
  if (!base || !project) throw Error('Phase 2 route declaration changed');
  const routes = new Map([['/','index-v018.html']]);
  for (const name of groups.flatMap(m=>literals(m[1]))) routes.set('/ui/v018/'+name,'v018/'+name);
  for (const name of [...literals(base),...literals(project)]) routes.set('/ui/phase2/'+name,name);
  let total=0;
  const assets=[...routes].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([route,relative])=>{
    const file=fs.realpathSync(path.join(web,relative));
    if (!file.startsWith(web+path.sep) || !fs.statSync(file).isFile()) throw Error('Unsafe or missing asset: '+relative);
    const content=fs.readFileSync(file);
    const type=mime.get(path.extname(file));
    if (!type || content.length===0 || content.length>2*1024*1024) throw Error('Unsupported asset: '+relative);
    total+=content.length;
    return {route, mime:type,size:content.length,sha256:sha(content),content:content.toString('base64')};
  });
  if (assets.length>100 || total>8*1024*1024) throw Error('Fixture resource limit exceeded');
  const entry=fs.readFileSync(path.join(web,'index-v018.html'),'utf8');
  for (const m of entry.matchAll(/\b(?:src|href)="(\/[^"]+)"/g)) {
    const route=m[1].split('?')[0];
    if (!routes.has(route)) throw Error('Missing entry dependency: '+route);
  }
  const version=JSON.parse(fs.readFileSync(path.join(developmentRoot,'package.json'),'utf8')).version;
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected stable source version');
  return {schema:1,version,sourceRouteSha256:sha(server),assets,excluded:['LiveKit SDK loaded on demand; media not tested','Admin/join and mobile surfaces','All live API data and authentication']};
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const output=process.argv[2];
  if (!output) throw Error('usage: build-windows-ui-bundle.mjs OUTPUT.json');
  const bundle=buildBundle();
  fs.writeFileSync(output,JSON.stringify(bundle)+'\n',{flag:'wx'});
  console.log(JSON.stringify({version:bundle.version,assets:bundle.assets.length,bytes:bundle.assets.reduce((n,a)=>n+a.size,0),bundleSha256:sha(fs.readFileSync(output))}));
}
