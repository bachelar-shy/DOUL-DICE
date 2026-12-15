// Test-only streaming HTTP proxy with two fixed local upstreams. Never deploy,
// publish ports or use live services. Close browser before backend teardown.
import assert from 'node:assert/strict';
import http from 'node:http';
const hop=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade','proxy-connection']);
function headers(input){
 const extra=new Set(String(input.connection??'').toLowerCase().split(',').map(x=>x.trim()));
 return Object.fromEntries(Object.entries(input).filter(([k])=>!hop.has(k)&&!extra.has(k)));
}
export async function withCacheRollingOrigin(before,after,fn){
 const nodes=[before,after].map(raw=>{
  const u=new URL(raw);assert.equal(u.protocol,'http:');assert.equal(u.hostname,'127.0.0.1');assert.equal(u.pathname,'/');assert.ok(u.port);
  assert.ok(!u.search&&!u.hash&&!u.username&&!u.password);
  return u;
 });
 assert.notEqual(nodes[0].port,nodes[1].port);
 let active=0;
 const server=http.createServer((req,res)=>{
  const local='127.0.0.1:'+server.address().port;
  if(!req.url.startsWith('/')||req.url.startsWith('//')||req.headers.host!==local||
     req.headers.origin&&req.headers.origin!=='http://'+local){
   res.writeHead(403,{'Cache-Control':'no-store'});res.end();return;
  }
  // The fixture service accepts its own loopback host only. Validate the
  // browser-facing host/origin first, then translate those exact values.
  const node=nodes[active],forward={...headers(req.headers),host:node.host};
  if(req.headers.origin)forward.origin=node.origin;
  const upstream=http.request({hostname:'127.0.0.1',port:node.port,path:req.url,method:req.method,headers:forward,agent:false},response=>{
   res.writeHead(response.statusCode,headers(response.headers));
   response.on('error',()=>res.destroy());response.pipe(res);
  });
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502,{'Cache-Control':'no-store'});res.end()});
  res.on('close',()=>upstream.destroy());req.on('aborted',()=>upstream.destroy());
  req.pipe(upstream);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  await fn({origin,advanceGeneration:async()=>{active=1}});
 }finally{await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})}
}
