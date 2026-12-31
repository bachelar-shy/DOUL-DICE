// Real browser module/stylesheet retention test with two isolated release
// artifacts and a switchable node. No live endpoints or production data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiCache,createWebUiRelease} from '../services/web-ui-cache.mjs';
const out=process.argv[2];if(!out||!fs.statSync(out).isDirectory())throw Error('Private evidence directory required');
const {chromium}=await import(process.env.DICE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.DICE_PLAYWRIGHT_MODULE).href:'playwright');
const moduleRoute='/ui/phase2/calendar/calendar-ui.js',childRoute='/ui/phase2/calendar/time-grid.js',cssRoute='/ui/phase2/calendar/calendar.css';
const originalCore=fs.readFileSync(new URL('../apps/web/v018/core.js',import.meta.url),'utf8');
const helper=originalCore.match(/function versionedStaticUiPath\(path\)\{[\s\S]*?\n\}/)?.[0];assert.ok(helper);
function make(v){
 const root=path.join(out,'release-'+v),web=path.join(root,'apps/web');fs.mkdirSync(path.join(web,'v018'),{recursive:true});fs.mkdirSync(path.join(web,'calendar'),{recursive:true});
 const routes=[{route:'/',source:'index-v018.html',mime:'text/html; charset=utf-8',aliases:[],capability:'base'}];
 function asset(route,source,mime,content,capability){fs.writeFileSync(path.join(web,source),content);routes.push({route,source,mime,aliases:[],capability})}
 asset('/ui/v018/probe.js','v018/probe.js','text/javascript; charset=utf-8',helper+`
 document.querySelector('#load').onclick=async()=>{
  try{
   const m=await import('${moduleRoute}');
   const link=document.createElement('link');link.rel='stylesheet';link.href=versionedStaticUiPath('${cssRoute}');
   const done=new Promise((yes,no)=>{link.onload=yes;link.onerror=no});document.head.append(link);await done;
   document.querySelector('#result').textContent=m.label;
  }catch{document.querySelector('#result').textContent='Denied'}
 };`,'base');
 asset(moduleRoute,'calendar/calendar-ui.js','text/javascript; charset=utf-8',"import {version} from './time-grid.js';export const label='Release '+version;",'phase2');
 asset(childRoute,'calendar/time-grid.js','text/javascript; charset=utf-8','export const version='+v+';','phase2');
 asset(cssRoute,'calendar/calendar.css','text/css; charset=utf-8','body{--release:'+v+'}','phase2');
 fs.writeFileSync(path.join(web,'index-v018.html'),'<!doctype html><html><head><meta charset="utf-8"><script defer src="/ui/v018/probe.js"></script></head><body><button id="load">Load module</button><div id="result"></div></body></html>');
 fs.writeFileSync(path.join(web,'desktop-ui-routes.json'),JSON.stringify({schema:2,routes,excluded:[]}));
 const registry=loadDesktopUiRoutes(root);return {registry,release:createWebUiRelease(registry)};
}
const old=make(1),next=make(2);
const a=createWebUiCache(old.registry,{retained:[next.release],generation:1});
const b=createWebUiCache(next.registry,{retained:[old.release],generation:2});
assert.equal(a.digest(moduleRoute),b.digest(moduleRoute));
assert.notEqual(a.digest(childRoute),b.digest(childRoute));
let active=a,capabilities={phase2:true},hits=[];
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(req.method==='GET'&&url.pathname==='/'){
  const bytes=active.html(),map=bytes.toString().match(/<script type="importmap">([^<]+)<\/script>/)[1];
  const cspHash=createHash('sha256').update(map).digest('base64');
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self' 'sha256-"+cspHash+"'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'"});
  return res.end(bytes);
 }
 if(active.serve(req,res,url,capabilities)){hits.push({url:url.pathname+url.search,status:res.statusCode,node:active.generation});return}
 res.writeHead(404,{'Cache-Control':'no-store'});res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;const report={scope:'macOS Chromium real same-origin HTTP and import maps, synthetic release modules only; not Windows or production deploy',results:[]};
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const ctx=await browser.newContext({serviceWorkers:'block'});
 try{
  const older=await ctx.newPage();await older.goto(origin);active=b;
  const newer=await ctx.newPage();await newer.goto(origin);
  // Both documents fetch lazy modules for the first time AFTER a node switch.
  for(const [page,expected,cache,node] of [[older,1,a,b],[newer,2,b,a]]){
   active=node;hits=[];await page.getByRole('button',{name:'Load module'}).click();
   await page.getByText('Release '+expected,{exact:true}).waitFor({timeout:8000});
   const css=await page.evaluate(()=>getComputedStyle(document.body).getPropertyValue('--release').trim());
   assert.equal(css,String(expected));
   assert.ok(hits.some(h=>h.url===childRoute+'?sha256='+cache.digest(childRoute)&&h.status===200),JSON.stringify(hits));
   assert.ok(hits.some(h=>h.url===cssRoute+'?sha256='+cache.digest(cssRoute)&&h.status===200));
   assert.ok(hits.every(h=>h.url.includes('?sha256=')),JSON.stringify(hits));
   report.results.push({document:expected,server:node.generation,module:'PASS',stylesheet:'PASS',hits});
  }
  active=b;capabilities={phase2:false};hits=[];
  const denied=await ctx.newPage();await denied.goto(origin);await denied.getByRole('button',{name:'Load module'}).click();
  await denied.getByText('Denied',{exact:true}).waitFor({timeout:8000});
  assert.ok(hits.some(h=>h.url.startsWith(moduleRoute+'?sha256=')&&h.status===404));
  report.results.push({disabledCapability:'PASS 404 before revalidation',hits});
 }finally{await ctx.close()}
 report.browser=browser.version();
 fs.writeFileSync(path.join(out,'retained-browser.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
