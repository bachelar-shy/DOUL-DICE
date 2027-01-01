import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {projectDecisionRoute} from '../services/decision-engine/project-decision-routes.mjs';
// Isolated fixture; actor is synthetic and fixed server-side.
export async function withDecisionBrowser({actor,service,decisionId,advisoryId,projectNames,projectChoices=[],nativeTasks=null,taskCategories=[],enableConfirmedTask=false,enableExecutionContext=false,executionContextRefs=[],locale='en'},check){
 const module=await readFile(new URL('../apps/web/project-decision/review-ui.js',import.meta.url),'utf8');
 const css=await readFile(new URL('../apps/web/project-decision/review.css',import.meta.url),'utf8');
 const boot="import {mountProjectDecisionReview} from '/review.js';const api=async(method,path,data,options)=>{const r=await fetch('/api/phase2/v1'+path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','Idempotency-Key':options?.idempotencyKey||crypto.randomUUID()},body:method==='GET'?undefined:JSON.stringify(data)});if(!r.ok)throw Error('Rejected');return r.json()};window.__decisionModule=mountProjectDecisionReview(document.querySelector('main'),{api,..."+JSON.stringify({decisionId,advisoryId,projectNames,projectChoices,taskCategories,enableConfirmedTask,enableExecutionContext,locale})+",loadExecutionContextRefs:async()=>"+JSON.stringify(executionContextRefs)+",onOpenTaskDraft:v=>window.__draftHandoff=v,onTaskCreated:id=>window.__createdTask=id});";
 const server=createServer(async(req,res)=>{
  const send=(status,type,value)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'"});res.end(value)};
  try{
   const host='127.0.0.1:'+server.address().port;if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host){send(403,'application/json','{}');return}
   const url=new URL(req.url,'http://'+host);
   if(req.method==='GET'&&url.pathname==='/'){send(200,'text/html; charset=utf-8','<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/review.css"><main></main><script type="module" src="/boot.js"></script>');return}
   if(req.method==='GET'&&url.pathname==='/review.css'){send(200,'text/css',css);return}
   if(req.method==='GET'&&url.pathname==='/review.js'){send(200,'text/javascript',module);return}
   if(req.method==='GET'&&url.pathname==='/boot.js'){send(200,'text/javascript',boot);return}
   const body=async()=>{if(req.headers['content-type']!=='application/json')throw Object.assign(Error('Invalid'),{status:400});let size=0,parts=[];for await(const chunk of req){size+=chunk.length;if(size>20000)throw Object.assign(Error('Too large'),{status:413});parts.push(chunk)}return JSON.parse(Buffer.concat(parts).toString('utf8'))};
   const r=await projectDecisionRoute(service,{actor,method:req.method,url,body,idempotencyKey:req.headers['idempotency-key']},{nativeTasks,enableExecutionContext});send(200,'application/json',JSON.stringify(r))
  }catch(e){send(e.status??500,'application/json','{}')}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 let browser;const errors=[];
 try{browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});const page=await browser.newPage({viewport:{width:1200,height:700}});page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));await check(page,'http://127.0.0.1:'+server.address().port);assert.deepEqual(errors,[])}
 finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
}
