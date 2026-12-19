// Verify the actual registered DICE source module graph using normal browser
// resolution; the HTTP host serves static assets only, all API requests denied.
// No authenticated Phase 2 workflow, Windows runtime or production service.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiCache} from '../services/web-ui-cache.mjs';
const dir=process.argv[2];if(!dir||!fs.statSync(dir).isDirectory())throw Error('Private evidence directory required');
const {chromium}=await import(process.env.DICE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.DICE_PLAYWRIGHT_MODULE).href:'playwright');
const cache=createWebUiCache(loadDesktopUiRoutes(),{generation:7}),hits=[];
// The actual document-generated import map, with a strict CSP hash.
// Omit the application bootstrap on this static-only graph harness.
const map=cache.html().toString().match(/<script type="importmap">([^<]+)<\/script>/)[1];
const data=cache.html().toString().match(/<script type="application\/json" id="dice-ui-assets">([^<]+)<\/script>/)[1];
const urls=JSON.parse(data);
const cspHash=createHash('sha256').update(map).digest('base64');
const actualHelper=fs.readFileSync(new URL('../apps/web/v018/core.js',import.meta.url),'utf8').match(/function versionedStaticUiPath\(path\)\{[\s\S]*?\n\}/)?.[0];assert.ok(actualHelper);
const html='<!doctype html><html><head><meta charset="utf-8"><script type="importmap">'+map+'</script><script type="application/json" id="dice-ui-assets">'+data+'</script><script src="/fixture-helper.js"></script></head><body>Graph probe</body></html>';
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(req.method==='GET'&&u.pathname==='/'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self' 'sha256-"+cspHash+"'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'"});
  return res.end(html);
 }
 if(req.method==='GET'&&u.pathname==='/fixture-helper.js'){
  res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(actualHelper);
 }
 if(cache.serve(req,res,u,{phase2:true,projectExecution:true})){hits.push({url:u.pathname+u.search,status:res.statusCode});return}
 res.writeHead(404,{'Cache-Control':'no-store'});res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
try{
 const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const ctx=await browser.newContext({serviceWorkers:'block'});
 try{
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base,{waitUntil:'load'});
  const exports=await page.evaluate(async()=>{
   const calendar=await import('/ui/phase2/calendar/calendar-ui.js');
   const mail=await import('/ui/phase2/mail/mail-ui.js');
   const project=await import('/ui/phase2/project-execution/workspace.js');
   const decision=await import('/ui/phase2/project-decision/review-ui.js');
   const styles=['/ui/phase2/calendar/calendar.css','/ui/phase2/mail/mail.css','/ui/phase2/project-execution/workspace.css'];
   for(const route of styles){
    const link=document.createElement('link');link.rel='stylesheet';link.href=versionedStaticUiPath(route);
    const done=new Promise((yes,no)=>{link.onload=yes;link.onerror=no});document.head.append(link);await done;
   }
   return {calendar:typeof calendar.mountCalendar,mail:Object.keys(mail).length,project:typeof project.mountExecutionWorkspace,decision:typeof decision.mountProjectDecisionReview,styles:styles.length};
  });
  assert.equal(exports.calendar,'function');assert.equal(exports.project,'function');assert.equal(exports.decision,'function');assert.ok(exports.mail>0);assert.equal(exports.styles,3);
  assert.ok(hits.length>=12);assert.ok(hits.every(h=>h.status===200&&Object.values(urls).includes(h.url)),JSON.stringify(hits));
  assert.deepEqual(errors,[]);
  const report={scope:'actual DICE Phase 2 static source modules and CSS imported; static-only loopback host, no API/auth workflow or Windows runtime',build:cache.build,browser:browser.version(),exports,hits,pageErrors:errors};
  fs.writeFileSync(path.join(dir,'actual-graph.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
 }finally{await ctx.close()}
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
