import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {randomUUID} from 'node:crypto';
// No production auth substitute: only an isolated synthetic test actor.
// Never mount this test harness against a real DB.
export async function withModuleBrowser({actor,route,hasTouch=false},check){
 const asset=async name=>readFile(new URL(name,import.meta.url),'utf8');
 const [moduleCode,moduleCss,theme]=await Promise.all([asset('../apps/web/calendar/calendar-ui.js'),asset('../apps/web/calendar/calendar.css'),asset('../apps/web/v018/navigation.css')]);
 const server=createServer(async(req,res)=>{
  try{
   const port=server.address().port,host='127.0.0.1:'+port;
   if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host){res.writeHead(403);res.end();return}
   const u=new URL(req.url,'http://'+host);
   const send=(code,type,data)=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'none'; connect-src 'self'; frame-ancestors 'none'"});res.end(data)};
   if(req.method==='GET'&&u.pathname==='/'){send(200,'text/html; charset=utf-8','<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/module.css"><style>html,body{margin:0;height:100%;font:14px system-ui}#app{height:100vh}#cards{display:none}body.card-test #app{display:none}body.card-test #cards{display:block;width:600px;max-width:100%;margin:12px}</style><main id="app"></main><section id="cards"></section><script type="module" src="/boot.js"></script>');return}
   if(req.method==='GET'&&u.pathname==='/theme.css'){send(200,'text/css',theme);return}
   if(req.method==='GET'&&u.pathname==='/module.css'){send(200,'text/css',moduleCss);return}
   if(req.method==='GET'&&u.pathname==='/calendar-mobile.css'){send(200,'text/css',await asset('../apps/web/mobile/calendar-mail.css'));return}
   if(req.method==='GET'&&u.pathname==='/time-grid.js'){send(200,'text/javascript',await asset('../apps/web/calendar/time-grid.js'));return}
   if(req.method==='GET'&&u.pathname==='/module.js'){send(200,'text/javascript',moduleCode);return}
   if(req.method==='GET'&&u.pathname==='/boot.js'){send(200,'text/javascript',BOOT);return}
   if(!u.pathname.startsWith('/api/phase2/v1/')){send(404,'application/json','{}');return}
   const body=async()=>{if(req.headers['content-type']!=='application/json')throw Object.assign(Error('Invalid body'),{status:400});let size=0,parts=[];for await(const chunk of req){size+=chunk.length;if(size>130000)throw Object.assign(Error('Too large'),{status:413});parts.push(chunk)}return JSON.parse(Buffer.concat(parts).toString('utf8'))};
   const result=await route({actor,method:req.method,url:u,body,idempotencyKey:req.headers['idempotency-key']});send(200,'application/json',JSON.stringify(result));
  }catch(e){res.writeHead(e.status??500,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:e.status?'Rejected':'Fixture error'}))}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 let browser;const errors=[];
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context=await browser.newContext({viewport:{width:1500,height:850},hasTouch});
  const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await check(page,'http://127.0.0.1:'+server.address().port);
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
}
const BOOT=`import {mountCalendar,mountResourceApprovalPanel,mountCalendarSettings} from '/module.js';
const api=async(method,path,data)=>{const r=await fetch('/api/phase2/v1'+path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:method==='GET'?undefined:JSON.stringify(data)});if(!r.ok)throw Error('Request rejected');return r.json()};
const params=new URLSearchParams(location.search),locale=params.get('locale')||'en';
if(params.get('dark')==='1')document.documentElement.dataset.theme='dark';
if(params.has('mobile')){
 document.documentElement.dataset.diceMobile='true';
 const css=document.createElement('link');css.rel='stylesheet';css.href='/calendar-mobile.css';document.head.append(css);
}
if(params.has('settings'))void mountCalendarSettings(document.querySelector('#app'),{api,locale});
else if(params.has('approval-resource'))mountResourceApprovalPanel(document.querySelector('#app'),{api,locale,resourceId:params.get('approval-resource')});
else window.__calendarModule=mountCalendar(document.querySelector('#app'),{api,locale,zone:'Asia/Bangkok',
 ...(params.has('reference')?{actorId:params.get('actor'),onOpenSettings:()=>{},viewOptions:{},editorOnly:params.has('editor-only'),
 ...(params.has('references')||params.has('calendar-reference')?{buildReferenceLink:id=>location.origin+'/?reference&actor='+encodeURIComponent(params.get('actor'))+'&calendar-reference='+id,initialReference:params.get('calendar-reference')}:{}),
 ...(params.has('directory')?{loadDirectory:()=>api('GET','/calendar/test-directory')}:{})}:{}),
 now:()=>new Date(params.get('fixture-now')||'2026-12-06T02:00:00Z'),
 ...(params.has('projects')?{loadProjects:()=>api('GET','/calendar/test-project-directory')}:{}),
 ...(params.has('tasks')?{loadTaskMilestones:q=>api('GET','/calendar/task-milestones?'+new URLSearchParams(q)),onOpenTask:(id,revision)=>window.__taskHandoff={id,revision}}:{})
});
`;
