// Optional Chromium smoke on an isolated synthetic context; not Windows WebView2 QA.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const [bundleFile,reportFile] = process.argv.slice(2);
if(!bundleFile || !reportFile) throw Error('usage: windows-hybrid-browser-smoke.mjs BUNDLE REPORT');
const {chromium} = await import(process.env.DICE_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.DICE_PLAYWRIGHT_MODULE).href : 'playwright');
const raw=fs.readFileSync(bundleFile),bundle=JSON.parse(raw);
const origin='https://dice-hybrid-fixture.invalid';
const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' blob: data:; font-src 'self'; media-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const assets=new Map(bundle.assets.map(x=>[x.route,x]));
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try {
 const ctx=await browser.newContext({viewport:{width:1180,height:760},serviceWorkers:'block'});
 const requests=[],errors=[];
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  requests.push({method:req.method(),origin:url.origin,path:url.pathname,status:null});
  const record=requests.at(-1);
  const headers={'Content-Security-Policy':csp,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
  const reply=(status,body,contentType)=>{record.status=status;return route.fulfill({status,headers,body,contentType})};
  if(url.origin!==origin||req.method()!=='GET')return reply(403,JSON.stringify({error:'Fixture denies external origins and writes.'}),'application/json');
  if(url.pathname==='/api/info'&&!url.search)return reply(200,JSON.stringify({mode:'fixture',version:bundle.version,password_login:false,fixture:true}),'application/json');
  const allowedIcon=['/ui/v018/dice-icon.svg','/ui/v018/dice-touch-icon.png'].includes(url.pathname)&&url.search==='?v=1';
  const asset=(!url.search||allowedIcon)?assets.get(url.pathname):undefined;
  return asset?reply(200,Buffer.from(asset.content,'base64'),asset.mime):reply(404,JSON.stringify({error:'Not included in the isolated fixture.'}),'application/json');
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 const start=performance.now();
 await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:10000});
 await page.locator('#fixture-login').waitFor({state:'visible',timeout:10000});
 const bootMs=Math.round(performance.now()-start);
 assert.equal(await page.locator('#login').isVisible(),true);
 assert.equal(await page.locator('#pilot-login').isVisible(),false);
 assert.equal(await page.locator('#app').isVisible(),false);
 const blocked=await page.evaluate(async()=>({login:(await fetch('/api/auth/login',{method:'POST'})).status,rooms:(await fetch('/api/rooms')).status}));
 assert.deepEqual(blocked,{login:403,rooms:404});
 assert.deepEqual(errors,[]);
 assert.ok(requests.every(r=>r.origin===origin));
 assert.ok(requests.filter(r=>r.path.startsWith('/ui/')).every(r=>r.status===200));
 const report={scope:'macOS Chromium, intercepted synthetic routes; not real Windows or live authentication',version:bundle.version,bundleSha256:createHash('sha256').update(raw).digest('hex'),browserVersion:browser.version(),loginVisible:true,bootMsSingleRunDiagnosticOnly:bootMs,requests:requests.length,assetRequests:requests.filter(r=>r.path.startsWith('/ui/')).length,blocked,errors};
 fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(report));
 await ctx.close();
}finally{await browser.close()}
