// Rehearse the exact deployed HTTP relay logic without binding its ports,
// modifying its source, contacting the tailnet or using live data/config.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createDice} from '../services/server.mjs';
import {createWebUiRelease} from '../services/web-ui-cache.mjs';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
const [snapshot,out]=process.argv.slice(2);
assert.ok(snapshot&&out&&fs.statSync(out).isDirectory());
const source=fs.readFileSync(snapshot,'utf8'),hash=x=>createHash('sha256').update(x).digest('hex');
const host=source.match(/const host='([a-z0-9.:-]+)';/)?.[1];
assert.ok(host&&host.endsWith(':10007'));
const service=createDice({database:path.join(out,'relay-fixture.sqlite'),standardWebCache:true});
let relay;
try{
 const upstream=await service.start(),port=Number(new URL(upstream).port);
 function replaceOnce(value,a,b){assert.equal(value.split(a).length,2,'Relay snapshot shape changed: '+a);return value.replace(a,b)}
 let code=replaceOnce(source,"upstream='127.0.0.1:18826'","upstream='127.0.0.1:"+port+"'");
 code=replaceOnce(code,"port:18826,","port:"+port+",");
 code=replaceOnce(code,"server.listen(18827,'127.0.0.1',()=>console.log('DICE tailnet relay ready on 127.0.0.1:18827'));","server.listen(0,'127.0.0.1',()=>console.log(server.address().port));");
 const fixture=path.join(out,'relay-loopback-fixture.mjs');
 fs.writeFileSync(fixture,code,{flag:'wx',mode:0o600});
 relay=spawn(process.execPath,[fixture],{stdio:['ignore','pipe','pipe']});
 const proxyPort=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Relay start timeout')),10000);let data='';
  relay.once('error',e=>{clearTimeout(timer);reject(e)});
  relay.once('exit',()=>{clearTimeout(timer);reject(Error('Relay exited'))});
  relay.stdout.on('data',chunk=>{data+=chunk;const n=Number(data.trim());if(data.includes('\n')&&Number.isInteger(n)&&n>0){clearTimeout(timer);resolve(n)}});
 });
 const request=(route,{method='GET',headers={}}={})=>new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port:proxyPort,path:route,method,headers:{host,origin:'https://'+host,...headers},timeout:10000},res=>{
   const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,bytes:Buffer.concat(chunks)}));res.on('error',reject)
  });req.on('timeout',()=>req.destroy(Error('timeout')));req.on('error',reject);req.end()
 });
 const release=createWebUiRelease(loadDesktopUiRoutes()),asset=release.assets.find(a=>a.route==='/ui/v018/core.js');
 assert.ok(asset);const route=asset.route+'?sha256='+asset.sha256,results=[];
 for(const encoding of ['identity','gzip','br','gzip, br']){
  const r=await request(route,{headers:{'accept-encoding':encoding}});
  assert.equal(r.status,200);assert.equal(hash(r.bytes),asset.sha256);
  assert.equal(r.headers['content-encoding'],undefined);
  assert.equal(r.headers['cache-control'],'private, max-age=31536000, immutable, no-transform');
  assert.equal(r.headers.vary,'Accept-Encoding');assert.equal(r.headers.etag,'"sha256-'+asset.sha256+'"');
  const conditional=await request(route,{headers:{'accept-encoding':encoding,'if-none-match':r.headers.etag}});
  assert.equal(conditional.status,304);assert.equal(conditional.bytes.length,0);assert.equal(conditional.headers.etag,r.headers.etag);
  const head=await request(route,{method:'HEAD',headers:{'accept-encoding':encoding}});
  assert.equal(head.status,200);assert.equal(head.bytes.length,0);assert.equal(Number(head.headers['content-length']),r.bytes.length);
  results.push({encoding,identityBytes:r.bytes.length,etag:r.headers.etag,conditional:304,head:200});
 }
 const root=await request('/');assert.equal(root.status,200);assert.equal(root.headers['cache-control'],'no-store');
 const info=await request('/api/info');assert.equal(info.status,200);assert.equal(info.headers['cache-control'],'no-store');
 const denied=await request(route,{headers:{origin:'https://different.invalid'}});assert.equal(denied.status,403);
 const wrong=await request(asset.route+'?sha256='+'0'.repeat(64));assert.equal(wrong.status,404);
 const result={passed:true,scope:'exact deployed relay source snapshot with only upstream and listening ports changed; disposable loopback fixture, not live Tailscale TLS or proxy',sourceSha256:hash(source),build:release.build,results,htmlNoStore:true,apiNoStore:true,crossOriginDenied:true,unknownHashDenied:true};
 fs.writeFileSync(path.join(out,'deployed-relay-report.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify(result));
}finally{
 if(relay&&relay.exitCode===null){const done=new Promise(resolve=>relay.once('exit',resolve));relay.kill('SIGTERM');await done}
 await service.close()
}
