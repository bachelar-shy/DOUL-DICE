// Private development preview. No production data or public Funnel.
import http from 'node:http';
const host=process.env.DICE_PREVIEW_HOST;
if(!host||!/^[-a-zA-Z0-9.]+(?::[0-9]{1,5})?$/.test(host))throw new Error('Set DICE_PREVIEW_HOST to the approved private preview host');
const origin='https://'+host;
const local='127.0.0.1:18796';
const server=http.createServer((req,res)=>{
  // The only intended upstream is the local Tailscale Serve reverse proxy.
  // Serve sets the authenticated tailnet-user identity header.
  const actualHost=req.headers.host;
  const forwardedHost=req.headers['x-forwarded-host'];
  if((actualHost!==host && forwardedHost!==host) ||
     !req.headers['tailscale-user-login'] ||
     (req.headers.origin&&req.headers.origin!==origin)){
    res.writeHead(403,{'Content-Type':'text/plain','Cache-Control':'no-store'});
    return res.end('Authenticated Tailscale preview only');
  }
  if(!req.url?.startsWith('/')||req.url.startsWith('//')||!['GET','HEAD','POST'].includes(req.method)){
    res.writeHead(405);return res.end();
  }
  const headers={host:local};
  for(const k of ['authorization','content-type','content-length','accept'])if(req.headers[k]!==undefined)headers[k]=req.headers[k];
  if(req.headers.origin)headers.origin='http://'+local;
  const upstream=http.request({host:'127.0.0.1',port:18796,path:req.url,method:req.method,headers},r=>{
    const responseHeaders={...r.headers};
    delete responseHeaders.connection;
    res.writeHead(r.statusCode,responseHeaders);r.pipe(res);
  });
  // The local translation pipeline validates every sentence; keep its timeout
  // distinct from ordinary API calls and long polls.
  const requestPath=new URL(req.url,'http://'+local).pathname;
  const translating=req.method==='POST'&&(requestPath==='/api/translation/draft'||/^\/api\/rooms\/[a-z0-9-]+\/messages\/[a-z0-9-]+\/translation$/.test(requestPath));
  upstream.setTimeout(translating?180000:15000,()=>upstream.destroy());
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end('dice development server unavailable')});
  req.on('aborted',()=>upstream.destroy());
  req.pipe(upstream);
});
server.listen(18797,'127.0.0.1',()=>console.log('dice tailnet preview adapter listening on 127.0.0.1:18797'));
