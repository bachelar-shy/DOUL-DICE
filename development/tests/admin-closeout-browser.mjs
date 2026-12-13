// Run with DICE_AXE_PATH pointing to an existing local axe-core package.
// No listener, live session, or network passthrough.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {directory,miss} from './admin-lookup-fixture.mjs';

const origin='http://127.0.0.1:32119';
const out=new URL('../../closeout/admin-screens/',import.meta.url);
const files=new Map([['/','admin/v016/index.html']]);
for(const name of ['admin.js','admin.css'])files.set('/admin-assets/v016/'+name,'admin/v016/'+name);
for(const name of ['dice-icon.svg','dice-logo.svg','feedback.css','feedback-ui.js','feedback-admin.js'])
 files.set('/ui/v018/'+name,'web/v018/'+name);
const strings={
 en:['Administrator Permissions','No matching content found','No employees in this department'],
 ko:['관리자 권한','일치하는 콘텐츠가 없습니다','이 부서에 직원이 없습니다'],
 vi:['Quyền quản trị viên','Không tìm thấy nội dung phù hợp','Không có nhân viên trong phòng ban này']
};
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[];
try{
 const axe=createRequire(import.meta.url)(process.env.DICE_AXE_PATH?resolve(process.env.DICE_AXE_PATH):'axe-core');
 await mkdir(out,{recursive:true});
 for(const [width,height] of [[1366,768],[1536,864],[1920,1080]])
 for(const locale of Object.keys(strings))
 for(const colorScheme of ['light','dark'])
 for(const restricted of [false,true]){
  const name=[width+'x'+height,locale,colorScheme,restricted?'directory':'full'].join('-');
  const row={name,browser:browser.version(),axe:axe.version,scans:[],screens:[],errors:[],passed:false};
  const page=await browser.newPage({locale,colorScheme,viewport:{width,height},serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>row.errors.push(e.message));
  const f=directory(restricted);
  try{
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin&&req.method()==='GET'){
     const file=files.get(url.pathname);
     if(file)return route.fulfill({path:fileURLToPath(new URL('../apps/'+file,import.meta.url))});
     if(url.pathname.startsWith('/api/')){
      try{return await route.fulfill({json:f.read(url.pathname+url.search,req.method())})}catch{return route.abort()}
     }
    }
    row.errors.push('Rejected request '+req.method()+' '+url.pathname);
    await route.abort();
   });
   await page.addInitScript(lang=>{
    localStorage.setItem('dice.ui.language',lang);
    sessionStorage.setItem('dice.admin.session.v1','a'.repeat(64));
   },locale);
   await page.goto(origin+(restricted?'/?page=roles':'/'));
   const q=s=>page.locator(s),rows=q('.employee-detail-link');
   const ids=()=>rows.evaluateAll(nodes=>nodes.map(n=>n.dataset.employeeId));
   const focused=el=>el.evaluate(e=>e===document.activeElement);
   await rows.first().waitFor();
   await page.addScriptTag({content:axe.source});
   const scan=async stage=>{
    const file=name+'-'+stage+'.png';
    const png=await page.screenshot({path:fileURLToPath(new URL(file,out)),animations:'disabled'});
    row.screens.push({file,sha256:createHash('sha256').update(png).digest('hex')});
    const finding=await page.evaluate(async()=>{
     const {violations,incomplete}=await window.axe.run(document,{runOnly:{type:'rule',values:[
      'aria-allowed-attr','aria-valid-attr-value','aria-required-children','aria-required-parent',
      'aria-dialog-name','color-contrast','label-content-name-mismatch','target-size'
     ]}});
     const summarize=items=>items.map(({id,nodes})=>({id,targets:nodes.map(n=>n.target)}));
     return {violations:summarize(violations),incomplete:summarize(incomplete)};
    });
    row.scans.push({stage,...finding});
   };
   const contrast=async selector=>{
    const ratio=await q(selector).evaluate(el=>{
     const lum=rgb=>rgb.match(/\d+/g).slice(0,3).map(v=>Number(v)/255)
      .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
     let bg=el;
     while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
     const [a,b]=[lum(getComputedStyle(el).color),lum(getComputedStyle(bg).backgroundColor)].sort((x,y)=>y-x);
     return (a+.05)/(b+.05);
    });
    (row.contrast??={})[selector]=ratio;
    assert.ok(ratio>=4.5,selector+' '+ratio);
   };
   const [roleTerm,noHit,noMembers]=strings[locale];
   const initial=await ids();
   assert.equal(initial.length,20);
   row.layout=await page.evaluate(()=>{
    const table=document.querySelector('.employee-table'),header=table.querySelector('th').getBoundingClientRect();
    const bottom=Math.min(innerHeight,table.getBoundingClientRect().bottom);
    const visible=[...table.querySelectorAll('tbody tr')].filter(r=>{
     const box=r.getBoundingClientRect();return box.top>=header.bottom-1&&box.bottom<=bottom;
    });
    return {lang:document.documentElement.lang,dark:matchMedia('(prefers-color-scheme: dark)').matches,
     surface:getComputedStyle(document.querySelector('.main')).backgroundColor,
     overflow:document.documentElement.scrollWidth-innerWidth,visibleRows:visible.length};
   });
   await scan('roster');
   assert.equal(row.layout.lang,locale);
   assert.equal(row.layout.dark,colorScheme==='dark');
   assert.equal(row.layout.overflow,0);
   assert.ok(row.layout.visibleRows>0);
   assert.equal(await q('#employee-lookup-hint').count(),Number(!restricted));
   if(!restricted)await contrast('#employee-lookup-hint');
   await contrast('button[data-department=all] > small');
   await contrast('.employee-tree-toggle');
   const feature=q('#feature-search');
   await feature.fill(roleTerm);
   const hit=q('#feature-results button');
   assert.equal(await hit.count(),Number(!restricted));
   if(!restricted){
    await hit.hover();
    await contrast('.feature-result-group');
    await feature.press('ArrowDown');
    assert.ok(await focused(hit));
   }
   await page.keyboard.press('Escape');
   assert.ok(await focused(feature));
   assert.equal(await feature.inputValue(),'');
   const left=q('.employee-lookup input'),tree=q('.employee-department-list');
   if(!restricted)await q('tbody .member-check').first().check();
   await left.fill(miss);
   assert.equal(await q('.employee-departments [role=status]').textContent(),noHit);
   assert.ok(await tree.isHidden());
   assert.deepEqual(await ids(),initial);
   if(!restricted)assert.ok(await q('tbody .member-check').first().isChecked());
   await scan('miss');
   await contrast('.employee-departments [role=status]');
   await left.press('Escape');
   assert.ok(await focused(left));
   const child=q('[data-department=design]'),toggle=q('[data-department-toggle=root]');
   await child.click();
   assert.equal(await q('.employee-empty h3').textContent(),noMembers);
   if(!restricted)assert.ok(await q('.batch-selection button').first().isDisabled());
   await toggle.press('Space');
   assert.ok(await child.isHidden());
   await toggle.click();
   assert.equal(await child.getAttribute('aria-pressed'),'true');
   assert.deepEqual(await ids(),[]);
   await q('[data-department=all]').click();
   assert.deepEqual(await ids(),initial);
   if(!restricted)assert.equal(await q('tbody .member-check:checked').count(),0);
   const status=q('.employee-tools select').first();
   assert.deepEqual(await status.locator('option').evaluateAll(opts=>opts.map(opt=>opt.value)),
    ['all','active','password_pending','suspended']);
   await status.selectOption('active');
   const active=await ids();
   assert.equal(active.length,19);
   await status.press('Space');
   await page.keyboard.press('Escape');
   assert.equal(await status.inputValue(),'active');
   assert.deepEqual(await ids(),active);
   await status.selectOption('all');
   for(let i=0;i<2;i++){
    await q('.employee-table th').first().click();
    assert.deepEqual(await ids(),initial);
   }
   const trigger=q('.employee-detail-link[data-employee-id="qa-08"]');
   await trigger.evaluate(b=>b.closest('tr').scrollIntoView({block:'center'}));
   const offset=()=>trigger.evaluate(b=>[b.closest('.employee-table').scrollTop,b.getBoundingClientRect().top]);
   for(const how of ['Escape','Close']){
    const before=await offset();
    await trigger.click();
    await q('#employee-detail[open]').waitFor();
    assert.equal(await q('#employee-more').isVisible(),!restricted);
    if(!restricted){
     await q('#employee-detail-fields').getByText('qa-eight@example.invalid',{exact:true}).waitFor();
     await q('#employee-more').click();
     assert.ok(await focused(q('#employee-more-actions button').first()));
     await page.keyboard.press('Escape');
     assert.ok(await focused(q('#employee-more')));
    }
    if(how==='Escape'){
     for(const tab of ['job','custom','access','basic']){
      await q('#employee-tab-'+tab).click();
      assert.equal(await q('#employee-tab-'+tab).getAttribute('aria-selected'),'true');
      assert.equal(await q('#employee-detail-panel').getAttribute('aria-labelledby'),'employee-tab-'+tab);
     }
     for(const [step,id] of [['next','qa-09'],['prev','qa-08']]){
      await q('#employee-'+step).click();
      assert.equal(await q('#employee-detail-summary small').textContent(),id);
      if(!restricted)await q('#employee-detail-fields').getByText(id==='qa-08'?'qa-eight@example.invalid':'qa-nine@example.invalid',{exact:true}).waitFor();
     }
     await page.keyboard.press('Escape');
    }
    else await q('#employee-detail-close').click();
    await q('#employee-detail').waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.dataset.employeeId==='qa-08');
    assert.deepEqual(await offset(),before);
   }
   if(restricted)assert.ok(!f.calls.some(([,url])=>/staff-record|custom-roles/.test(url)));
   assert.deepEqual(f.denied,[]);
   assert.deepEqual(row.errors,[]);
   assert.ok(row.scans.every(s=>!s.violations.length),'axe violations');
   row.passed=true;
  }catch(e){row.errors.push(e.message.slice(0,700))}
  finally{
   await page.close();
   results.push(row);
   await writeFile(new URL('observations.json',out),JSON.stringify(results,null,2)+'\n');
   console.log(name,row.passed?'pass':row.errors);
  }
 }
 assert.equal(results.filter(r=>r.passed).length,36);
}finally{await browser.close()}
