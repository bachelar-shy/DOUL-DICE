import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {API_PREFIX, createFeedbackRoute} from '../services/feedback/index.mjs';

export const origin='http://127.0.0.1:32128';
const info={mode:'pilot',version:'0.9.9',password_login:true,feedback:true};
const shellData=new Map([
 ['GET /api/info',info],['GET /api/translation/status',{enabled:false}],
 ['GET /api/rooms',{rooms:[]}],['GET /api/labels',{labels:[]}],
 ['POST /api/activity',{}],['GET /api/inbox',{unread:0,entries:[]}],
]);
const assets=new Map([
 ['/','web/index-v018.html'],['/admin','admin/v016/index.html'],
 ['/admin-assets/v016/admin.js','admin/v016/admin.js'],['/admin-assets/v016/admin.css','admin/v016/admin.css'],
]);

export function launchFeedbackBrowser(){
 const singleProcess=process.env.DICE_FEEDBACK_SINGLE_PROCESS==='1';
 return chromium.launch({
  headless:true,executablePath:process.env.DICE_CHROME_PATH,
  args:singleProcess?['--single-process','--disable-gpu']:[],
 })
}

export async function routeFeedbackFixture(context,{service,accounts}){
 const dispatch=createFeedbackRoute(service);
 const sessions=new Map(),overrides=new Map(),writes=[],reads=[],errors=[];
 const access=accounts.map(({id,admin=false})=>({id,admin,name:id,token:randomBytes(32).toString('hex')}));
 context.on('page',page=>page.on('pageerror',err=>errors.push(err.message)));
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),method=req.method(),path=url.pathname;
  if(url.origin!==origin)return route.abort();
  const asset=assets.get(path)??(/^\/ui\/v018\/[a-z0-9.-]+\.(?:js|css|svg|png)$/.test(path)?'web'+path.slice(3):null);
  if(method==='GET'&&asset)return route.fulfill({path:fileURLToPath(new URL('../apps/'+asset,import.meta.url))});
  if(path==='/api/auth/login'&&method==='POST'){
   const {user,password}=req.postDataJSON();
   const account=access.find(item=>item.id===user);
   if(!account||password!=='synthetic-password')return route.fulfill({status:401,json:{error:'Bad fixture login'}});
   sessions.set('Bearer '+account.token,account);
   return route.fulfill({json:{token:account.token,user:{id:account.id,name:account.name}}})
  }
  const account=sessions.get(req.headers().authorization);
  if(path==='/api/me'&&method==='GET'&&account)return route.fulfill({json:{role:'member',capabilities:account.admin?['feedback_admin']:[]}});
  if(path==='/api/me/profile'&&method==='GET'&&account)return route.fulfill({json:{profile:{id:account.id,name:account.name}}});
  if(path==='/api/auth/logout'&&method==='POST'){sessions.delete(req.headers().authorization);return route.fulfill({json:{}})}
  if(path==='/api/updates'&&method==='GET')return route.fulfill({status:503,json:{}});
  const key=method+' '+path;
  if(shellData.has(key))return route.fulfill({json:shellData.get(key)});
  if(!path.startsWith(API_PREFIX+'/')){
   errors.push('Unexpected fixture request '+key);return route.abort()
  }
  const endpoint=path.slice(API_PREFIX.length);
  const idempotencyKey=req.headers()['idempotency-key'];
  if(method==='GET')reads.push({endpoint,query:Object.fromEntries(url.searchParams),actor:account?.id});
  else writes.push({path:endpoint,key:idempotencyKey,actor:account?.id});
  const operation=method+' '+endpoint+url.search;
  const override=overrides.get(operation);
  overrides.delete(operation);
  const reply=async()=>{
   try{
    const result=await dispatch({actor:account?.id,method,url,idempotencyKey,body:()=>req.postDataJSON()});
    return {status:result.status??200,json:result.body??result}
   }catch(e){
    if(!e.status)throw e;
    return {status:e.status,json:{error:e.message,code:e.code}}
   }
  };
  await route.fulfill(await (override?override(reply):reply()))
 });
 return {reads,writes,errors,overrides}
}

export async function signIn(page,id,{admin=false,initialPath=admin?'/admin':'/'}={}){
 await page.goto(origin+initialPath);
 const form=page.locator(admin?'#pilot':'#pilot-login');
 await form.locator('input[autocomplete=username]').fill(id);
 await form.locator('input[type=password]').fill('synthetic-password');
 await form.locator('button[type=submit]').click()
}

export function assertFixtureClean({errors}){
 assert.deepEqual(errors,[])
}
