// Browser-only fixture. Real candidate shell/UI with intercepted synthetic
// module reads. No PostgreSQL, providers, device capture or outbound messages.
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';

assert.ok(process.env.DICE_AXE_PATH,'Set DICE_AXE_PATH to the existing axe-core package');
const axe=createRequire(import.meta.url)(resolve(process.env.DICE_AXE_PATH));
const output=resolve(process.env.DICE_MODULE_A11Y_RESULTS??'module-a11y-results.json');
const requested=process.argv.slice(2);
if(process.env.DICE_MODULE_CAPTURE_DIR)await mkdir(process.env.DICE_MODULE_CAPTURE_DIR,{recursive:true});
const modules=requested.length?requested:['tasks','mail','meetings'];
assert.ok(modules.every(module=>['tasks','mail','meetings'].includes(module)));
const scopes={tasks:'#tasks-main',mail:'#phase2-main',meetings:'#mtg-center'};
const localeMail={
 en:{empty:'No messages',error:'Unable to load mail',share:'Share to chat',unavailable:'Unavailable'},
 ko:{empty:'메일 없음',error:'메일을 불러올 수 없습니다.',share:'채팅에 공유',unavailable:'사용할 수 없음'},
 vi:{empty:'Không có thư',error:'Không thể tải thư',share:'Chia sẻ vào chat',unavailable:'Không khả dụng'}
};
const mailbox={id:'fixture-mailbox',address:'reader@example.test'};
const meetingId='00000000-0000-4000-8000-000000000042';
const meeting={id:meetingId,room_id:'fixture-room',title:'Fixture review',kind:'meeting',mode:'video',state:'scheduled',
 my_role:'member',my_state:'invited',host_id:'jiwon',version:1,starts_at:'2027-01-10T09:00:00Z',members:[],attendance:[],capabilities:{}};
const message={id:'fixture-message',mailboxId:mailbox.id,threadId:'fixture-thread',folder:'inbox',subject:'Fixture reader',
 sender:'sender@example.test',recipients:[],isRead:true,isStarred:false,sourceVersion:1,revision:1,
 receivedAt:'2026-12-12T10:00:00Z',bodyText:'FIXTURE_PRIVATE_MAIL_BODY',preview:'Fixture preview'};
const category={id:'fixture-general',name:'Fixture general'};
const task={id:'fixture-task',title:'Fixture task',user:'minh',revision:1,user_name:'Fixture owner',category:category.id,category_name:category.name,
 task_type:'action',status:'active',display_status:'active',due:'2027-01-10T09:00:00+07:00',
 subtasks:[{id:'one',title:'First child',done:false},{id:'two',title:'Second child',done:true}]};
const rows=[];
const checks=['aria-allowed-attr','aria-valid-attr-value','aria-required-children','aria-required-parent','aria-dialog-name','color-contrast','label-content-name-mismatch','target-size'];
const flush=()=>writeFile(output,JSON.stringify({scope:'loopback synthetic UI/API fixtures',axe:axe.version,results:rows},null,2)+'\n');
const dir=await mkdtemp(join(tmpdir(),'dice-communication-module-a11y-'));
const svc=createDice({database:join(dir,'fixture.sqlite'),uiVersion:'v024'});
let browser;
try{
 const origin=await svc.start();
 assert.equal(new URL(origin).hostname,'127.0.0.1');
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const widths=process.env.DICE_A11Y_QUICK==='1'?[[1366,768]]:process.env.DICE_A11Y_WIDTHS==='middle'?[[1536,864]]:process.env.DICE_A11Y_WIDTHS==='all'?[[1366,768],[1536,864],[1920,1080]]:[[1366,768],[1920,1080]];
 const theme=process.env.DICE_A11Y_THEME==='dark'?'dark':'light';
 const locales=process.env.DICE_A11Y_LOCALE?[process.env.DICE_A11Y_LOCALE]:process.env.DICE_A11Y_QUICK==='1'?['en']:['en','ko','vi'];
 assert.ok(locales.every(x=>['en','ko','vi'].includes(x)));
 const states=process.env.DICE_A11Y_STATE?[process.env.DICE_A11Y_STATE]:['populated','empty','error','restricted'];
 assert.ok(states.every(x=>['populated','empty','error','restricted'].includes(x)));
 for(const module of modules)for(const [width,height] of widths)for(const locale of locales)
  for(const state of states){
   const context=await browser.newContext({viewport:{width,height},colorScheme:theme,serviceWorkers:'block'});
   const record={module,width,height,locale,state,theme,scans:[],unexpected:[]};rows.push(record);
   let readFailed=state==='error',detailDenied=state==='restricted',fixtureToken=null;
   let releaseReads=false,logoutVerified=false;
   // Expose only synthetic fixture control, not application internals or real auth.
   await context.exposeBinding('fixtureReleaseReads',()=>{releaseReads=true});
   // Keep a failing read failing until an actual retry button click. Flipping
   // the fixture before the click lets a background poll remove the button.
   await context.addInitScript(()=>document.addEventListener('click',event=>{
    if(event.target.closest?.('#tasks-load-retry,.dm-read-retry,.mtg-read-retry'))void window.fixtureReleaseReads()
   },true));

   try{
    await context.addInitScript(()=>{
     Object.defineProperty(navigator.mediaDevices,'enumerateDevices',{configurable:true,value:async()=>[
      {kind:'audioinput',deviceId:'fixture-mic',label:'Fixture microphone'},
      {kind:'audiooutput',deviceId:'fixture-output',label:'Fixture speaker'},
      {kind:'videoinput',deviceId:'fixture-camera',label:'Fixture camera'}
     ]});
    });
    await context.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url()),path=url.pathname;
     if(url.origin!==origin){record.unexpected.push('outside loopback: '+url.origin);return route.abort()}
     if(path==='/api/dev/login'){
      const result=await route.fetch();
      if(result.ok()){
       const body=await result.json();fixtureToken=body.token;record.loginStatus=result.status();
       return route.fulfill({response:result,json:body})
      }
      record.loginStatus=result.status();
      return route.fulfill({response:result})
     }
     if(releaseReads)readFailed=false;
     const ok=json=>route.fulfill({json});
     const fault=(status,error)=>route.fulfill({status,json:{error}});
     if(path==='/api/info'){
      const response=await route.fetch();
      return route.fulfill({response,json:{...await response.json(),tasks_native_api:true,meetings:true,phase2:{mail:true,chat_targets:true}}});
     }
     if(/^\/ui\/phase2\/mail\/mail-ui\.js$|^\/ui\/phase2\/mail\/mail\.css$/.test(path)){
      const name=path.split('/').at(-1);
      const body=await readFile(new URL('../apps/web/mail/'+name,import.meta.url),'utf8');
      return route.fulfill({contentType:name.endsWith('.css')?'text/css':'text/javascript',body});
     }
     if(!/^\/api\/(tasks\/|meetings(?:\/|$)|phase2\/v1\/mail\/)/.test(path))return route.continue();
     if(req.method()!=='GET'){record.unexpected.push(req.method()+' '+path);return fault(403,'Fixture reads only')}
     if(path==='/api/tasks/access')return ok({available:true,native:true});
     if(path==='/api/tasks/replies')return ok({rows:[]});
     if(path==='/api/tasks/view'){
      if(module==='tasks'&&readFailed)return fault(503,'Task service unavailable');
      const tasks=module!=='tasks'||state==='empty'?[]:state==='restricted'
       ?[{...task,title:'Source access unavailable',source_restricted:true,subtasks:[]}]:[task];
      return ok({native:true,server_filtered:true,me:{id:'minh',name:'Fixture owner'},now:'2026-12-13T12:00:00+07:00',
       categories:[category],tasks,project_categories:[],active_page:{page:1,pages:1,total:tasks.length},task_revision:state});
     }
     if(path==='/api/meetings'){
      if(module==='meetings'&&readFailed)return fault(503,'Meeting connection timed out');
      return ok({meetings:module==='meetings'&&state!=='empty'?[meeting]:[]});
     }
     if(path==='/api/meetings/'+meetingId)return detailDenied?fault(403,'Meeting unavailable'):ok({meeting});
     const mail='/api/phase2/v1/mail',account=mail+'/accounts/'+mailbox.id;
     if(path===mail+'/accounts'){
      if(readFailed)return fault(503,'Fixture failure');
      return ok({mailboxes:[mailbox]});
     }
     if(path===mail+'/chat-targets')return ok({targets:[]});
     if(path===account+'/personal/label')return ok({entries:[]});
     if(path===account+'/folders')return ok({folders:[]});
     if(path===account+'/smart-inbox')return ok({enabled:false});
     if(path===account+'/messages')return ok({messages:state==='empty'?[]:[message]});
     if(path===mail+'/messages/'+message.id)return state==='restricted'?fault(404,'Fixture denial'):ok(message);
     record.unexpected.push(req.method()+' '+path);
     return fault(404,'Unexpected fixture route');
    });
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',err=>record.unexpected.push(err.message));
    record.step='navigate';await page.goto(origin);
    record.step='fixture login';await page.locator('[data-user=minh]').click();
    await page.waitForFunction(()=>!loginBusy&&!!person);
    assert.equal(record.loginStatus,200,'Fixture login must succeed');
    record.step='initial message history';
    await page.waitForFunction(()=>!entryPending&&!!person);
    record.step='apply locale/theme';
    await page.evaluate(({locale,theme})=>{setUiPreference('language',locale);setUiPreference('theme',theme)},{locale,theme});
    await page.evaluate(axe.source);
    async function scan(selector){
     const result=await page.evaluate(async ({selector,checks})=>{
      const outcome=await axe.run(selector,{runOnly:{type:'rule',values:checks}});
      const r=document.querySelector(selector).getBoundingClientRect();
      return {width:r.width,height:r.height,violations:outcome.violations.map(rule=>({
       id:rule.id,nodes:rule.nodes.map(item=>({target:item.target,summary:item.failureSummary}))
      })),incomplete:outcome.incomplete.map(rule=>rule.id)};
     },{selector,checks});
     record.scans.push({selector,...result});
     return result;
    }
    record.step='module '+module+' '+state;
    if(module==='tasks'){
     await page.locator('#nav-tasks').click();
     if(state==='error'){
      await page.locator('#tasks-load-retry').waitFor();
      await scan('#tasks-main');
      await page.locator('#tasks-load-retry').click();
      await page.locator('[data-task-id=fixture-task]').waitFor();
      assert.equal(await page.locator('#tasks-error').textContent(),'');
      record.readOnlyRecovery=true
     }
     else if(state==='empty')await page.locator('#tasks-list > p.note').first().waitFor();
     else{
      await page.locator('[data-task-id=fixture-task]').click();
      const count=await page.locator('#tasks-detail .task-subtask').count();
      assert.equal(count,state==='restricted'?0:2);
      if(state==='populated'){
       assert.equal(await page.locator('#tasks-detail .task-subtask label button').count(),0);
       await page.locator('#tasks-new').click();await page.locator('#tasks-create-dialog[open]').waitFor();
       const result=await scan('#tasks-create-dialog');
       assert.ok(!result.violations.some(rule=>rule.id==='aria-dialog-name'));
       assert.ok(result.width>=480,'Task creation dialog should not shrink to its contents: '+result.width);
       await page.keyboard.press('Escape');
      }
     }
    }else if(module==='mail'){
     await page.locator('#nav-mail').click();
     const copy=localeMail[locale];
     if(state==='empty'||state==='error'){
      if(state==='error'){
       const retry=page.locator('.dm-status .dm-read-retry');await retry.waitFor();await scan(scopes.mail);
       await retry.click();
       await page.locator('.dm-row[data-message-id=fixture-message]').waitFor();
       assert.equal(await page.locator('.dm-status').textContent(),'');
       record.readOnlyRecovery=true
      }else await page.waitForFunction(text=>document.querySelector('.dm-status')?.textContent===text,copy.empty);
     }else{
      const row=page.locator('.dm-row[data-message-id=fixture-message]');
      await row.click();
      if(state==='restricted'){
       await page.locator('.dm-reader').getByText(copy.unavailable,{exact:true}).waitFor();
       assert.equal(await page.locator('.dm-reader .dm-read-retry').count(),0);
       assert.equal(await page.locator('.dm-reader').getByText(message.bodyText,{exact:true}).count(),0);
      }else{
       await page.locator('.dm-reader').getByRole('heading',{name:message.subject}).waitFor();
       assert.equal(await row.getAttribute('aria-current'),'true');
       assert.equal(await row.getAttribute('aria-selected'),null);
       await page.locator('.dm-reader').getByRole('button',{name:copy.share,exact:true}).click();
       const dialog=page.getByRole('dialog',{name:copy.share,exact:true});
       await dialog.waitFor();
       assert.ok(!(await scan('.dm-share-picker')).violations.some(rule=>rule.id==='aria-dialog-name'));
       await page.keyboard.press('Escape');
      }
     }
    }else{
     await page.locator('#mtg-open').click();
     if(state==='error'){
      const retry=page.locator('#mtg-center-error .mtg-read-retry');
      await retry.waitFor();await scan('#mtg-center');
      await retry.click();
      await page.locator('.mtg-list-item[data-meeting-id="'+meetingId+'"]').waitFor();
      await page.waitForFunction(()=>!document.querySelector('#mtg-center-error').textContent);
      record.readOnlyRecovery=true
     }
     else if(state==='empty')await page.locator('.mtg-empty').first().waitFor();
     else{
      await page.locator('.mtg-list-item[data-meeting-id="'+meetingId+'"]').click();
      if(state==='restricted'){
       await page.locator('#mtg-center-error').filter({hasText:/\S/}).waitFor();
       assert.equal(await page.locator('#mtg-panel').isVisible(),false);
       const expected={en:'Meeting unavailable',ko:'회의를 사용할 수 없습니다',vi:'Không thể truy cập cuộc họp'}[locale];
       assert.equal(await page.locator('#mtg-center-error').textContent(),expected);
       assert.equal(await page.locator('#mtg-center-error .mtg-read-retry').count(),0);
      }else{
       await page.locator('#mtg-panel').waitFor();await scan('#mtg-panel');
       if(process.env.DICE_A11Y_QUICK==='1'){
        detailDenied=true;
        await page.locator('#mtg-open').click();
        await page.locator('#mtg-panel').waitFor({state:'hidden'});
        await page.waitForFunction(id=>!document.querySelector('.mtg-list-item[data-meeting-id="'+id+'"]'),meetingId);
        detailDenied=false;record.revocationCleared=true
       }
       if(await page.locator('#mtg-panel').isVisible())await page.locator('#mtg-close').click();
       await page.locator('#mtg-settings-open').click();
       const audio=page.locator('#mtg-settings-tab-audio'),video=page.locator('#mtg-settings-tab-video');
       await audio.waitFor();await audio.press('ArrowDown');
       assert.equal(await video.getAttribute('aria-selected'),'true');
       assert.equal(await page.locator('#mtg-settings-content').getAttribute('aria-labelledby'),'mtg-settings-tab-video');
       const uploaded=await scan('#mtg-home-settings');
       assert.ok(!uploaded.violations.some(rule=>rule.id==='aria-required-parent'||rule.id==='aria-required-children'));
       await page.keyboard.press('Escape');
      }
     }
    }
    record.step='accessibility scan';await scan(scopes[module]);
    if(process.env.DICE_MODULE_CAPTURE_DIR){const file=join(process.env.DICE_MODULE_CAPTURE_DIR,`${module}-${locale}-${width}x${height}-${state}-${theme}.png`);await page.screenshot({path:file,animations:'disabled'});record.screenshot=file;}
    assert.deepEqual(record.unexpected,[]);
    record.step='complete';
    record.status='exercised';
   }catch(error){record.status='fixture-failure';record.error=String(error)}
   finally{
    // Do not change the 100-session production security cap. Retire the
    // real fixture session after each case, even when a test fails.
    try{
     if(fixtureToken){
      const response=await fetch(origin+'/api/auth/logout',{method:'POST',headers:{Authorization:'Bearer '+fixtureToken,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)});
      assert.equal(response.status,200,'Fixture session logout');
      const denied=await fetch(origin+'/api/me',{headers:{Authorization:'Bearer '+fixtureToken},signal:AbortSignal.timeout(5000)});
      assert.equal(denied.status,401,'Retired fixture token must be rejected');
      logoutVerified=true
     }
     if(record.status==='exercised')assert.ok(logoutVerified,'Test session cleanup not verified')
    }catch(e){record.status='fixture-failure';record.cleanupError=String(e)}
    record.logoutVerified=logoutVerified;
    await context.close();await flush()
   }
  }
 console.log(JSON.stringify({browser:browser.version(),axe:axe.version,cases:rows.length,fixtureFailures:rows.filter(r=>r.status==='fixture-failure').length}));
 if(rows.some(row=>row.status==='fixture-failure'))process.exitCode=1;
}finally{
 try{await browser?.close()}finally{try{await svc.close()}finally{await rm(dir,{recursive:true,force:true});await flush()}}
}
