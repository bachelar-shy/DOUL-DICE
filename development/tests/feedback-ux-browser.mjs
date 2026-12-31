// FB-20261214-0007–0009. The stock PC and Admin entry points use only synthetic fixtures.
import assert from 'node:assert/strict';
import {API_PREFIX, createFeedbackService, createMemoryAttachmentStore, createMemoryFeedbackRepository} from '../services/feedback/index.mjs';
import {assertFixtureClean, launchFeedbackBrowser, routeFeedbackFixture, signIn} from './feedback-browser-fixture.mjs';

const owner='synthetic-reporter', reviewer='synthetic-triage', other='synthetic-other', sparseOwner='synthetic-sparse-reporter';
const accounts=[{id:owner},{id:reviewer,admin:true},{id:other},{id:sparseOwner}];
const repo=createMemoryFeedbackRepository({
 users:accounts.map(({id})=>({id,name:id,role:'member',enabled:1})),
 roleAssignments:[{user_id:reviewer,role:'feedback_triage'}],
});
const service=createFeedbackService({repo,attachmentStore:createMemoryAttachmentStore()});
const labels={
 en:{mine:'My reports',completed:'Completed',reports:'Reports',type:'Type',module:'Module',from:'Completed from (UTC+7)',through:'Completed through (UTC+7)',search:'Search',more:'Load more',statuses:['Received','Triage','Planned','In progress','Verification','Resolved','Deferred','Duplicate','Reopened']},
 ko:{mine:'내 제보',completed:'완료된 제보',reports:'제보 목록',type:'유형',module:'메뉴',from:'완료 시작일 (UTC+7)',through:'완료 종료일 (UTC+7)',search:'검색',more:'더 보기',statuses:['신규 접수','검토 중','개발 예정','수정 중','수정됨 · 검증 중','처리 완료','보류','중복','재검토']},
 vi:{mine:'Góp ý của tôi',completed:'Góp ý đã hoàn thành',reports:'Danh sách góp ý',type:'Loại',module:'Phân hệ',from:'Hoàn thành từ ngày (UTC+7)',through:'Hoàn thành đến ngày (UTC+7)',search:'Tìm kiếm',more:'Xem thêm',statuses:['Đã tiếp nhận','Đang phân loại','Đã lên kế hoạch','Đang xử lý','Đã sửa · Đang kiểm tra','Đã xử lý','Tạm hoãn','Trùng lặp','Mở lại']},
};
const statuses=['received','triage','planned','in_progress','verification','resolved','deferred','duplicate','reopened'];
const activeStatuses=statuses.filter(s=>s!=='resolved');
const scanHint={
 en:'No matches in the pages checked. Load more to continue.',
 ko:'확인한 페이지에 조건에 맞는 제보가 없습니다. 계속하려면 더 보기를 누르세요.',
 vi:'Không có góp ý phù hợp trong các trang đã kiểm tra. Chọn Xem thêm để tiếp tục.',
};
const button=(root,name)=>root.getByRole('button',{name,exact:true});
const rowIds=root=>root.locator('tbody tr').evaluateAll(rows=>rows.map(row=>row.dataset.reportId));
let serial=0;
async function seed({reporter=owner,status='received',category='bug',module='tasks',completedAt='2026-01-06T10:00:00Z',notice=false,long=false}={}){
 const now=new Date(Date.UTC(2025,11,1,0,serial++));
 const r=await repo.createReport({
  reporter_id:reporter,category,description:'Synthetic feedback '+serial+(long?'\nA long synthetic report detail.'.repeat(100):''),
  context_json:{module},attachment_ids:[],now,
 });
 return (await repo.updateReport(r.id,r.revision,row=>{
  row.status=status;
  if(status==='resolved'){
   Object.assign(row,{verified_at:completedAt,deployed_at:completedAt,deployed_version:'fixture',
    resolved_at:completedAt,completion_notice_pending:notice})
  }
 },now)).after
}
const beforeDay=await seed({reporter:other,status:'resolved',completedAt:'2026-01-01T16:59:59Z'});
const dayEnd=await seed({reporter:other,status:'resolved',completedAt:'2026-01-02T16:59:59Z'});
await repo.updateReport(dayEnd.id,dayEnd.revision,row=>{row.classified_module=null},new Date('2026-01-02T17:00:00Z'));
const olderOwn=await seed({status:'resolved',module:'calendar'});
const dayStart=await seed({status:'resolved',completedAt:'2026-01-01T17:00:00Z',notice:true});
const privateComment='Synthetic staff-only note';
await repo.addComment({report_id:dayStart.id,author_id:reviewer,visibility:'private',kind:'note',body:privateComment,now:new Date('2026-01-02T01:00:00Z')});
const differentType=await seed({reporter:other,status:'resolved',category:'improvement',completedAt:'2026-01-02T01:00:00Z'});
const differentModule=await seed({reporter:other,status:'resolved',module:'mail',completedAt:'2026-01-02T01:00:00Z'});
const active=[];
for(let i=0;i<34;i++)active.push(await seed({status:activeStatuses[i%activeStatuses.length],long:i===4}));
const ownCompleted=[];
for(let i=0;i<24;i++)ownCompleted.push(await seed({status:'resolved',module:'calendar'}));
const archive=[];
for(let i=0;i<253;i++)archive.push(await seed({reporter:other,status:'resolved'}));

await verifyReportFlows();
await verifyLocalizedBadges();
await verifySparseOwnReports();

async function verifyReportFlows(){
 const browser=await launchFeedbackBrowser();
 try{
  const context=await browser.newContext({locale:'en-US',viewport:{width:1280,height:760},serviceWorkers:'block'});
  const fixture=await routeFeedbackFixture(context,{service,accounts});
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  await signIn(page,owner);
  const fab=page.locator('#dice-feedback-button'),dialog=page.locator('#dice-feedback-dialog');
  const scroller=dialog.locator('.fb-dialog-body');
  const myRows=dialog.locator('.fb-report-row:visible');
  const myRow=report=>myRows.filter({hasText:report.fb_number});
  const ownStatuses=paths=>page.evaluate(async paths=>{
   const headers={Authorization:'Bearer '+sessionStorage.getItem('dice.web.session.v1')};
   return Promise.all(paths.map(async path=>(await fetch(path,{headers})).status))
  },paths.map(path=>API_PREFIX+path));
  await fab.getByText('1',{exact:true}).waitFor();
  await fab.click();
  await button(dialog,'My reports').click();
  await myRows.first().waitFor();
  assert.equal(await button(dialog,'Management').count(),0);
  assert.equal(await myRow(dayStart).count(),0);
  assert.deepEqual(await ownStatuses(['/admin/reports?status=resolved','/reports/'+dayEnd.id]),[403,403]);
  await button(dialog,'Load more').click();
  await myRows.nth(25).waitFor();
  await button(dialog,'Load more').click();
  const target=myRow(active[4]);
  await target.waitFor();
  assert.deepEqual(await myRows.locator('strong').allTextContents(),active.toReversed().map(r=>r.fb_number));
  assert.ok(fixture.reads.some(r=>r.endpoint==='/my/reports'&&r.query.cursor),'My reports must follow raw cursors past resolved rows');
  await target.scrollIntoViewIfNeeded();
  const scrollBefore=await scroller.evaluate(el=>el.scrollTop);
  const targetBefore=await target.boundingBox();
  const listReads=fixture.reads.filter(r=>r.endpoint==='/my/reports').length;
  assert.ok(scrollBefore>500);
  await target.click();
  const back=button(dialog,'Back');
  await dialog.locator('.fb-report-top').getByText(active[4].fb_number,{exact:true}).waitFor();
  assert.equal(await button(dialog,'Reopen').count(),0);
  assert.ok(await back.evaluate(el=>el===document.activeElement));
  assert.equal(await scroller.evaluate(el=>el.scrollTop),0);
  const backBefore=await back.boundingBox();
  await scroller.evaluate(el=>{el.scrollTop=el.scrollHeight});
  assert.ok(await scroller.evaluate(el=>el.scrollTop)>500);
  assert.deepEqual(await back.boundingBox(),backBefore);
  await back.press('Enter');
  assert.equal(await scroller.evaluate(el=>el.scrollTop),scrollBefore);
  assert.deepEqual(await target.boundingBox(),targetBefore);
  assert.ok(await target.evaluate(el=>el===document.activeElement));
  assert.equal(fixture.reads.filter(r=>r.endpoint==='/my/reports').length,listReads);
  console.log('PASS 0007 PC Feedback → My reports → paginated detail → keyboard Back, '+scrollBefore+' px and row focus restored');

  // Open real Management from the widget under the original triage capability.
  const staff=await context.newPage();
  await signIn(staff,reviewer);
  await staff.locator('#dice-feedback-button').click();
  const adminPage=context.waitForEvent('page');
  await button(staff.locator('#dice-feedback-dialog'),'Management').click();
  const admin=await adminPage;
  await admin.waitForURL('**/admin?page=feedback');
  await admin.locator('#username').fill(reviewer);
  await admin.locator('#password').fill('synthetic-password');
  await admin.locator('#pilot button[type=submit]').click();
  const panel=admin.locator('#feedback-admin');
  const adminLoad=button(panel,'Load more'),completed=button(panel,'Completed');
  const boundedStatus=panel.getByRole('status').filter({hasText:scanHint.en});
  const reportReads=()=>fixture.reads.filter(r=>r.endpoint==='/admin/reports'&&r.actor===reviewer);
  const expectedReports=(await service.listAdminReports(reviewer,{limit:100})).items.map(r=>r.id);
  await panel.locator('tbody tr').first().waitFor();
  assert.deepEqual(reportReads().map(r=>r.query),[{limit:'50'}]);
  assert.deepEqual(await rowIds(panel),expectedReports.slice(0,50));
  await adminLoad.click();
  await panel.locator('tbody tr').nth(50).waitFor();
  assert.deepEqual(reportReads().map(r=>r.query),[{limit:'50'},{limit:'50',cursor:expectedReports[49]}]);
  assert.deepEqual(await rowIds(panel),expectedReports.slice(0,100));
  assert.equal(await completed.evaluate(el=>el.previousElementSibling.textContent),'Reports');
  await completed.click();
  await panel.locator('tbody tr').first().waitFor();
  assert.equal(await panel.locator('tbody .fb-report-status:not([data-status=resolved])').count(),0);
  await panel.getByLabel(labels.en.from).fill('2026-01-03');
  await panel.getByLabel(labels.en.through).fill('2026-01-02');
  await button(panel,'Search').click();
  assert.equal(await panel.getByLabel(labels.en.through).evaluate(el=>el.validity.customError),true);
  await panel.getByLabel(labels.en.from).fill('2026-01-02');
  await panel.getByRole('combobox',{name:'Type'}).selectOption('bug');
  await panel.getByRole('combobox',{name:'Module'}).selectOption('tasks');
  let readIndex=reportReads().length;
  await button(panel,'Search').click();
  await boundedStatus.waitFor();
  assert.deepEqual(await rowIds(panel),[]);
  assert.ok(await adminLoad.isEnabled());
  assert.equal(await panel.getByText('No matching reports.',{exact:true}).isVisible(),false);
  const filtered=reportReads().slice(readIndex);
  assert.equal(filtered.length,4);
  assert.deepEqual(filtered[0].query,{limit:'50',status:'resolved',category:'bug'});
  assert.deepEqual(filtered.map(r=>r.query.cursor),[undefined,archive[203].id,archive[153].id,archive[103].id]);

  // Return an already checked cursor from the next batch, then fail once on its second read.
  const fourthCursor=archive[53].id,fifthCursor=archive[3].id;
  const requestKey=cursor=>'GET /admin/reports?limit=50&status=resolved&category=bug&cursor='+cursor;
  fixture.overrides.set(requestKey(fourthCursor),async reply=>{
   const r=await reply();return {...r,json:{...r.json,next_cursor:archive[103].id}}
  });
  readIndex=reportReads().length;
  await adminLoad.click();
  const retry=button(panel,'Retry');
  await retry.waitFor();
  assert.deepEqual(reportReads().slice(readIndex).map(r=>r.query.cursor),[fourthCursor]);
  assert.ok(await adminLoad.isEnabled());
  assert.equal(await panel.getByText('No matching reports.',{exact:true}).isVisible(),false);
  fixture.overrides.set(requestKey(fifthCursor),async()=>({status:503,json:{error:'Synthetic page failure'}}));
  readIndex=reportReads().length;
  await retry.click();
  await retry.waitFor();
  assert.equal(await retry.count(),1);
  assert.deepEqual(reportReads().slice(readIndex).map(r=>r.query.cursor),[fourthCursor,fifthCursor]);
  readIndex=reportReads().length;
  await retry.click();
  await button(panel,dayStart.fb_number).waitFor();
  assert.deepEqual(reportReads().slice(readIndex).map(r=>r.query.cursor),[fourthCursor,fifthCursor]);
  assert.equal(await retry.count(),0);
  assert.equal(await boundedStatus.isVisible(),false);
  assert.deepEqual(await rowIds(panel),[dayStart.id,dayEnd.id]);
  assert.equal(await button(panel,beforeDay.fb_number).count(),0);
  assert.equal(await button(panel,differentModule.fb_number).count(),0);
  assert.equal(await button(panel,differentType.fb_number).count(),0);
  await button(panel,dayStart.fb_number).click();
  await panel.getByText(privateComment,{exact:true}).waitFor();
  console.log('PASS 0009 Admin Reports uses one request per page. Completed checks 4 empty pages, rejects a cross-batch cursor repeat in 1 request, and reaches the match on page 6 after retry');

  await button(dialog,'Completed').click();
  await myRow(ownCompleted.at(-1)).waitFor();
  assert.equal(await myRow(active[4]).count(),0);
  assert.equal(await myRow(dayEnd).count(),0);
  assert.equal(await dialog.getByText('Completion notice · 1',{exact:true}).count(),1);
  await myRow(dayStart).waitFor();
  assert.deepEqual(await myRows.locator('strong').allTextContents(),[...ownCompleted.toReversed(),dayStart].map(r=>r.fb_number));
  assert.deepEqual(fixture.writes,[]);
  const ackPath='/reports/'+dayStart.id+'/notices/ack';
  const acked=page.waitForResponse(r=>r.url().endsWith(API_PREFIX+ackPath)&&r.ok());
  await myRow(dayStart).click();
  await acked;
  await dialog.locator('.fb-report-top').getByText(dayStart.fb_number,{exact:true}).waitFor();
  assert.equal(await dialog.getByText(privateComment,{exact:true}).count(),0);
  assert.equal((await service.listOwnReports(owner)).pending_notices,0);
  await dialog.getByLabel('Reason',{exact:true}).fill('The synthetic issue still occurs.');
  await button(dialog,'Reopen').click();
  await dialog.locator('.fb-report-top [data-status=reopened]').waitFor();
  await button(dialog,'Back').click();
  assert.equal(await myRow(dayStart).count(),0);
  await button(dialog,'Load more').click();
  await myRow(olderOwn).waitFor();
  assert.deepEqual(await myRows.locator('strong').allTextContents(),[...ownCompleted.toReversed(),olderOwn].map(r=>r.fb_number));
  await button(dialog,'My reports').click();
  await myRows.first().waitFor();
  await button(dialog,'Load more').click();
  await myRows.nth(25).waitFor();
  await button(dialog,'Load more').click();
  await myRow(dayStart).waitFor();
  assert.equal(await myRow(dayStart).locator('[data-status=reopened]').textContent(),'Reopened');
  assert.deepEqual(fixture.writes.map(({path,actor})=>({path,actor})),[
   {path:ackPath,actor:owner},{path:'/reports/'+dayStart.id+'/reopen',actor:owner},
  ]);
  readIndex=reportReads().length;
  await button(panel,'Refresh').click();
  await panel.getByText('Select report',{exact:true}).waitFor();
  await boundedStatus.waitFor();
  assert.equal(reportReads().length-readIndex,4,'refreshing a reopened detail must not start a second scan');
  await adminLoad.click();
  await button(panel,dayEnd.fb_number).waitFor();
  assert.deepEqual(await rowIds(panel),[dayEnd.id]);
  await button(panel,'Reports').click();
  await panel.locator('tbody tr').first().waitFor();
  await panel.getByRole('combobox',{name:'Status',exact:true}).selectOption('reopened');
  await button(panel,'Search').click();
  await button(panel,dayStart.fb_number).waitFor();
  assert.ok(await panel.locator('tbody tr').evaluateAll(rows=>rows.every(row=>row.querySelector('[data-status=reopened]'))));

  await completed.click();
  await boundedStatus.waitFor();
  await panel.getByLabel(labels.en.from).fill('2099-01-01');
  await panel.getByLabel(labels.en.through).fill('');
  readIndex=reportReads().length;
  await button(panel,'Search').click();
  await boundedStatus.waitFor();
  assert.equal(reportReads().length-readIndex,4);
  readIndex=reportReads().length;
  await adminLoad.click();
  await panel.getByText('No matching reports.',{exact:true}).waitFor();
  assert.equal(reportReads().length-readIndex,2);
  assert.equal(await boundedStatus.isVisible(),false);
  assert.equal(await adminLoad.isVisible(),false);
  assertFixtureClean(fixture);
  console.log('PASS 0009 Completed shows the global empty result only after exhausting the archive in 4 + 2 reads');
  console.log('PASS 0009 regular reporter Completed → own notice auto-read → reopen → My reports, with private and foreign rows isolated');
 }finally{await browser.close()}
}

async function verifyLocalizedBadges(){
 const palettes=new Map();
 for(const [language,copy] of Object.entries(labels)){
  for(const colorScheme of ['light','dark']){
   const browser=await launchFeedbackBrowser();
   try{
    const localized=await browser.newContext({locale:language,colorScheme,viewport:{width:1280,height:760},serviceWorkers:'block'});
    const fixture=await routeFeedbackFixture(localized,{service,accounts});
    const page=await localized.newPage();
    await signIn(page,owner);
    await page.locator('#dice-feedback-button').click();
    const dialog=page.locator('#dice-feedback-dialog');
    await button(dialog,copy.mine).click();
    await dialog.locator('.fb-report-row').first().waitFor();
    await button(dialog,copy.more).click();
    await dialog.locator('.fb-report-row').nth(25).waitFor();
    await inspectBadges(dialog,copy,activeStatuses,'reporter '+language+' '+colorScheme,palettes);
    await button(dialog,copy.completed).click();
    await dialog.locator('.fb-report-row [data-status=resolved]').first().waitFor();
    await inspectBadges(dialog,copy,['resolved'],'reporter '+language+' '+colorScheme,palettes);
    const admin=await localized.newPage();
    await signIn(admin,reviewer,{admin:true,initialPath:'/admin?page=feedback'});
    const panel=admin.locator('#feedback-admin');
    await button(panel,copy.completed).click();
    await panel.getByLabel(copy.from).waitFor();
    await panel.getByLabel(copy.through).waitFor();
    await panel.getByRole('combobox',{name:copy.type}).waitFor();
    await panel.getByRole('combobox',{name:copy.module}).waitFor();
    await button(panel,copy.search).waitFor();
    await panel.locator('tbody [data-status=resolved]').first().waitFor();
    await inspectBadges(panel,copy,['resolved'],'admin '+language+' '+colorScheme,palettes);
    assert.equal(await button(panel,copy.reports).getAttribute('aria-pressed'),'false');
    await panel.getByLabel(copy.from).fill('2026-01-02');
    await panel.getByLabel(copy.through).fill('2026-01-02');
    await panel.getByRole('combobox',{name:copy.type}).selectOption('bug');
    await button(panel,copy.search).click();
    await panel.getByRole('status').filter({hasText:scanHint[language]}).waitFor();
    assert.ok(await button(panel,copy.more).isEnabled());
    assertFixtureClean(fixture)
   }finally{await browser.close()}
  }
 }
 assert.notEqual(palettes.get('reporter en light:resolved').bg,palettes.get('reporter en dark:resolved').bg);
 assert.notEqual(palettes.get('admin en light:resolved').bg,palettes.get('admin en dark:resolved').bg);
 const minimum=Math.min(...Array.from(palettes.values(),badge=>badge.contrast));
 console.log('PASS 0008 all 9 localized status labels in KO/VI/EN and light/dark with shared admin coverage, '+minimum.toFixed(2)+':1 minimum text contrast');
 console.log('PASS 0009 continuation status and enabled Load more in KO/VI/EN and light/dark');
}

async function verifySparseOwnReports(){
 const active=await seed({reporter:sparseOwner});
 const resolved=[];
 for(let i=0;i<126;i++)resolved.push(await seed({reporter:sparseOwner,status:'resolved',notice:i===0}));
 const browser=await launchFeedbackBrowser();
 try{
  const context=await browser.newContext({locale:'en-US',serviceWorkers:'block'});
  const fixture=await routeFeedbackFixture(context,{service,accounts});
  const page=await context.newPage();
  await signIn(page,sparseOwner);
  const fab=page.locator('#dice-feedback-button'),dialog=page.locator('#dice-feedback-dialog');
  const more=button(dialog,'Load more'),mine=button(dialog,'My reports');
  const status=dialog.getByRole('status').filter({hasText:scanHint.en});
  const listReads=()=>fixture.reads.filter(r=>r.endpoint==='/my/reports'&&r.query.limit==='25');
  await fab.getByText('1',{exact:true}).waitFor();
  await fab.click();
  await mine.click();
  await status.waitFor();
  assert.deepEqual(listReads().map(r=>r.query.cursor),[undefined,resolved[101].id,resolved[76].id,resolved[51].id]);
  assert.equal(await dialog.getByText('No matching reports.',{exact:true}).isVisible(),false);
  assert.equal(await dialog.getByText('Completion notice · 1',{exact:true}).count(),1);
  assert.ok(await more.isEnabled());

  const started=Promise.withResolvers(),resume=Promise.withResolvers();
  fixture.overrides.set('GET /my/reports?limit=25&cursor='+resolved[26].id,async reply=>{
   started.resolve();
   await resume.promise;
   return reply()
  });
  await more.click();
  await started.promise;
  await button(dialog,'Send feedback').first().click();
  await dialog.locator('#fb-description').waitFor();
  const response=page.waitForResponse(r=>r.url().endsWith('limit=25&cursor='+resolved[26].id));
  resume.resolve();
  await response;
  await mine.click();
  await status.waitFor();
  assert.deepEqual(listReads().slice(4).map(r=>r.query.cursor),[
   resolved[26].id,undefined,resolved[101].id,resolved[76].id,resolved[51].id,
  ]);
  await more.click();
  await dialog.locator('.fb-report-row').filter({hasText:active.fb_number}).waitFor();
  assert.deepEqual(listReads().slice(-2).map(r=>r.query.cursor),[resolved[26].id,resolved[1].id]);
  assert.equal(await more.isVisible(),false);
  assert.equal(await status.isVisible(),false);
  assert.equal(await dialog.getByText('Completion notice · 1',{exact:true}).count(),1);
  assert.deepEqual(fixture.writes,[]);
  assertFixtureClean(fixture);
  console.log('PASS 0009 My reports checks 4 empty pages, cancels further reads on navigation, then reaches page 6 in 2 reads with the notice count intact')
 }finally{await browser.close()}
}

async function inspectBadges(root,copy,expected,configuration,palettes){
 const backgrounds=new Set();
 for(const status of expected){
  const badge=root.locator('.fb-report-status[data-status="'+status+'"]').first();
  assert.equal(await badge.textContent(),copy.statuses[statuses.indexOf(status)]);
  const {bg,fg,contrast}=await badge.evaluate(el=>{
   const lum=rgb=>rgb.match(/\d+/g).slice(0,3).map(v=>Number(v)/255)
    .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   const style=getComputedStyle(el),bg=style.backgroundColor,fg=style.color;
   const values=[lum(bg),lum(fg)].sort((a,b)=>b-a);
   return {bg,fg,contrast:(values[0]+.05)/(values[1]+.05)}
  });
  assert.ok(contrast>=4.5,configuration+' '+status+' text contrast '+contrast+' ('+fg+' on '+bg+')');
  backgrounds.add(bg);
  palettes.set(configuration+':'+status,{bg,contrast})
 }
 assert.equal(backgrounds.size,expected.length,configuration+' distinct status backgrounds')
}
