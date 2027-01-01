// Synthetic DICE Projects Overview reproduction for location-card wrapping and
// the two schedule-range controls. It never calls a server or writes business data.
// Usage: node tests/project-overview-layout-browser.mjs <evidence-directory>
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const out=resolve(process.argv[2]??'../../overview-browser-evidence');
await mkdir(out,{recursive:true});
const sourceRoot=fileURLToPath(new URL('../..',import.meta.url));
const sourceHead=execFileSync('git',['rev-parse','HEAD'],{cwd:sourceRoot,encoding:'utf8'}).trim();
const appRoot=new URL('../apps/web/',import.meta.url);
const cssPaths=['v018/shell.css','v018/workflow.css','v018/navigation.css','v018/phase2-host.css','project-execution/workspace.css'];
const css=(await Promise.all(cssPaths.map(path=>readFile(new URL(path,appRoot),'utf8')))).join('\n');
const jsFiles=new Set([
 'project-execution/workspace.js','project-execution/monograph-shell.js','project-execution/rea-workflows.js',
 'project-execution/management-ui.js','project-execution/master-data-ui.js','project-execution/utilization-ui.js'
]);
const locations={
 en:'North Quay Cultural and Community Design Studio, Building C, Level 12, 84 Harbour Avenue, Central District, Ho Chi Minh City, Vietnam — long synthetic location value for wrapping checks.',
 ko:'베트남 호찌민시 중앙구 하버 애비뉴 84번지 C동 12층 노스키 문화·커뮤니티 설계 스튜디오 — 긴 위치 값 줄바꿈 확인용 합성 문구입니다.',
 vi:'Xưởng thiết kế văn hóa và cộng đồng North Quay, tòa C, tầng 12, số 84 đại lộ Harbour, quận Trung tâm, Thành phố Hồ Chí Minh, Việt Nam — chuỗi địa điểm tổng hợp dài để kiểm tra xuống dòng.'
};
const localeLabels={en:'Location',ko:'위치',vi:'Địa điểm'};
const cases=[
 {locale:'en',width:1842,height:870},
 {locale:'ko',width:1842,height:870},
 {locale:'vi',width:1842,height:870},
 {locale:'ko',width:900,height:800},
 {locale:'vi',width:900,height:800},
 {locale:'ko',width:390,height:844},
 {locale:'vi',width:390,height:844}
];
const previousLocationLineCounts={
 'overview-1842x870-en':8,'overview-1842x870-ko':4,'overview-1842x870-vi':7,
 'overview-900x800-ko':7,'overview-900x800-vi':12,
 'overview-390x844-ko':5,'overview-390x844-vi':8
};
const html='<!doctype html><html><head><meta charset="utf-8"><style>'+css+
 '\n:root{--nav:#fafafa;--feed-background:#fafafa;--list:#fff;--surface:#fff;--ink:#222;--muted:#666;--line:#ddd;--hover:#f0f2f5;--selected:#eaf0ff;--accent:#3268db;--accent-ink:#244eaa;--soft:#f7f7f7}'+
 '\nhtml,body{height:100%;margin:0}#fixture-shell{height:100vh;display:grid;grid-template-columns:180px 6px minmax(0,1fr);min-width:0;overflow:hidden}.rail{display:flex;flex-direction:column;gap:6px;padding:12px;border-right:1px solid var(--line);min-width:0}#fixture-divider{border:0;border-left:1px solid var(--line)}#phase2-main{min-width:0;min-height:0;height:100%;overflow:hidden}#phase2-workspace{width:100%;height:100%;min-width:0;min-height:0}'+
 '\n@media(max-width:900px){#fixture-shell{grid-template-columns:156px 6px minmax(0,1fr)}}@media(max-width:650px){#fixture-shell{display:block;height:100vh;overflow:auto}.rail{display:none}#fixture-divider{display:none}#phase2-main{height:auto;min-height:100vh;overflow:visible}#phase2-workspace{height:auto;min-height:100vh}}'+
 '</style></head><body><div id="fixture-shell"><aside class="rail" aria-label="DICE navigation"><strong>DICE</strong><button>Messages</button><button>Calendar</button><button>Projects</button><span style="margin-top:auto">Synthetic fixture</span></aside><div id="fixture-divider" aria-hidden="true"></div><main id="phase2-main"><div id="phase2-workspace"></div></main></div></body></html>';

const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||undefined});
const results=[];
try{
 const page=await browser.newPage({viewport:{width:1842,height:870},deviceScaleFactor:1,locale:'en-US',serviceWorkers:'block'});
 page.setDefaultTimeout(8000);
 const pageErrors=[];page.on('pageerror',error=>pageErrors.push(error.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://dice-overview.test')return route.abort();
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
  const relative=url.pathname.replace(/^\//,'');
  if(!jsFiles.has(relative))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(relative,appRoot),'utf8')});
 });
 await page.goto('http://dice-overview.test/');

 for(const c of cases){
  await page.setViewportSize({width:c.width,height:c.height});
  const location=locations[c.locale];
  await page.evaluate(async({locale,location})=>{
   window.__fixtureApp?.dispose();
   window.__fixtureApiLog=[];
   const {mountExecutionWorkspace}=await import('/project-execution/workspace.js');
   const project={id:'synthetic-project-01',code:'SYN-01',name:'Synthetic Overview Project',role:'manager',archived_at:null};
   const phases=[{id:'phase-a',project_id:project.id,name:'Concept and schematic design',state:'active',forecast_start:'2026-01-05',forecast_finish:'2026-05-31',revision:1,phase_revision:1}];
   const api=async(method,path)=>{
    const entry={method,path,stub:null};window.__fixtureApiLog.push(entry);
    if(method!=='GET')throw Error('Fixture forbids writes: '+method+' '+path);
    if(path==='/api/projects'){entry.stub='projects';return {projects:[project]}}
    if(path==='/api/projects/registration'){entry.stub='registration';return {can_create:false}}
    if(path.includes('/dashboard?')){entry.stub='dashboard';return {project,phases:{planned:0,active:1,on_hold:0,complete:0},milestones:{past_forecast:0,undated:0},issues_past_due:0,deliverables:{rework:0,reject:0},issues:{},plan_nodes:{}}}
    if(path.includes('/baselines/preview')){entry.stub='baselines/preview';return {snapshot:{phases,nodes:[{id:'milestone-a',kind:'milestone',name:'Synthetic review',forecast_finish:'2026-04-20',state:'planned'}]}}}
    if(path.endsWith('/setup?locale='+encodeURIComponent(locale))){entry.stub='setup';return {can_apply:false,templates:[],receipt:null}}
    if(path.endsWith('/phases/order')){entry.stub='phases/order';return {phase_ids:['phase-a']}}
    if(path.endsWith('/profile')){entry.stub='profile';return {project,profile:{project_type:'Synthetic public building',location_label:location,service_scope:'Synthetic architecture and public realm scope',note:null,revision:1}}}
    if(path.endsWith('/master-data/parties')){entry.stub='master-data/parties';return {items:[{party_role:'client',is_client:true,active:true,party_active:true,display_name:'Synthetic Civic Client'}]}}
    if(path.endsWith('/master-data/staffing-plan')){entry.stub='master-data/staffing-plan';return {items:[{stale:false,people:[{planned_minutes:480,scheduled_minutes:420}]}]}}
    if(path.endsWith('/management/summary')){entry.stub='management/summary';return {basis:{currency:'VND',scale:0},totals:{budget_minor:'420000000',logged_value_minor:'115000000'},coverage:{matching_currency:true,phases:1,budgeted:1}}}
    if(path.endsWith('/people')){entry.stub='people';return {items:[{user_id:'synthetic-member-01',display_name:'Synthetic Member'}]}}
    if(path.endsWith('/overview?limit=20')){entry.stub='overview';return {project,sections:{tasks:{available:true,items:[],next_cursor:null,limited:false}}}}
    throw Error('Unexpected fixture GET '+path)
   };
   window.__fixtureApp=mountExecutionWorkspace(document.querySelector('#phase2-workspace'),{
    api,actorId:'synthetic-manager',localDate:'2026-04-10',locale,enableManagement:true,enableMaster:true,
    guidedWorkspace:true,initialProject:{id:project.id,registered:true}
   });
  },{locale:c.locale,location});
  try{
   await page.waitForFunction(()=>!!document.querySelector('[data-overview-card="client"]'),null,{timeout:15000,polling:50});
  }catch(error){
   const diagnostics=await page.evaluate(()=>({
    apiLog:window.__fixtureApiLog??[],
    pageText:document.body.innerText,
    pageHtml:document.body.innerHTML.slice(0,20000),
    workspaceHtml:document.querySelector('#phase2-workspace')?.innerHTML.slice(0,20000)??null,
    cards:[...document.querySelectorAll('.mono-overview-card')].map(node=>({text:node.innerText,html:node.outerHTML.slice(0,3000)}))
   }));
   const name=`overview-${c.width}x${c.height}-${c.locale}`;
   await page.screenshot({path:join(out,name+'-missing-card.png'),fullPage:false});
   await writeFile(join(out,name+'-missing-card.json'),JSON.stringify({case:name,waitError:String(error),pageErrors,...diagnostics},null,2)+'\n');
   throw Error(`Overview client card did not mount for ${name}; diagnostics saved to ${join(out,name+'-missing-card.json')}`);
  }
  const snapshot=await page.evaluate(({locale})=>{
   const card=document.querySelector('[data-overview-card="client"]');
   const label=[...card.querySelectorAll('dt')].find(node=>node.textContent==='Location'||node.textContent==='위치'||node.textContent==='Địa điểm');
   const value=label?.nextElementSibling;
   const facts=value?.parentElement;
   const rect=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,left:r.left,top:r.top,width:r.width,height:r.height,right:r.right,bottom:r.bottom}};
   const style=value?getComputedStyle(value):null;
   const range=document.createRange();if(value?.firstChild)range.selectNodeContents(value);
   const textRects=value?.firstChild?[...range.getClientRects()].map(r=>({top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height})):[];
   const ancestors=[];for(let node=value;node&&node.id!=='phase2-workspace';node=node.parentElement){const cs=getComputedStyle(node);const r=node.getBoundingClientRect();ancestors.push({tag:node.tagName,className:typeof node.className==='string'?node.className:'',overflowX:cs.overflowX,overflowY:cs.overflowY,rect:{top:r.top,bottom:r.bottom,left:r.left,right:r.right},clientWidth:node.clientWidth,clientHeight:node.clientHeight,scrollWidth:node.scrollWidth,scrollHeight:node.scrollHeight})}
   const select=card.closest('.mono-overview-layout')?.querySelector('.mono-detail-timeline-tools select');
   const fitButton=card.closest('.mono-overview-layout')?.querySelector('.mono-detail-timeline-tools button:last-of-type');
   const timeline=card.closest('.mono-overview-layout')?.querySelector('.mono-detail-timeline');
   const budgetCard=document.querySelector('[data-overview-card="budget"]');
   const projectType=[...card.querySelectorAll('dt')].find(node=>node.textContent==='Project type'||node.textContent==='프로젝트 유형'||node.textContent==='Loại dự án');
   const editProfile=[...document.querySelectorAll('.execution-overview-intro button')].find(node=>node.textContent.trim());
   const valueBox=value?rect(value):null;
   const rangeOverhangs=valueBox?textRects.map(r=>({
    leftPx:Math.max(0,valueBox.left-r.left),rightPx:Math.max(0,r.right-valueBox.right),
    topPx:Math.max(0,valueBox.top-r.top),bottomPx:Math.max(0,r.bottom-valueBox.bottom)
   })):[];
   const maxRangeOverhangPx=rangeOverhangs.length?Math.max(...rangeOverhangs.flatMap(r=>Object.values(r))):null;
   const valueHasScrollOverflow=!!value&&(value.scrollWidth>value.clientWidth||value.scrollHeight>value.clientHeight);
   const valueOverflowClips=valueHasScrollOverflow&&[style?.overflowX,style?.overflowY].some(x=>['hidden','clip','auto','scroll'].includes(x));
   const clipsText=ancestors.filter(a=>{
    const horizontal=['hidden','clip','auto','scroll'].includes(a.overflowX)&&textRects.some(r=>r.left<a.rect.left||r.right>a.rect.right);
    const vertical=['hidden','clip','auto','scroll'].includes(a.overflowY)&&textRects.some(r=>r.top<a.rect.top||r.bottom>a.rect.bottom);
    return horizontal||vertical
   }).map(a=>({tag:a.tag,className:a.className,overflowX:a.overflowX,overflowY:a.overflowY,rect:a.rect}));
   return {locale,locationText:value?.textContent??null,locationLabel:label?.textContent??null,valueRect:valueBox,
    valueClient:{width:value?.clientWidth??null,height:value?.clientHeight??null,scrollWidth:value?.scrollWidth??null,scrollHeight:value?.scrollHeight??null},
    valueTextAlign:style?.textAlign??null,
    locationWidthRatio:facts?.clientWidth?value.clientWidth/facts.clientWidth:null,
    rangeOverhangs,maxRangeOverhangPx,
    rangeOverhangClassification:clipsText.length>0||valueOverflowClips?'actual-clipping-evidence':maxRangeOverhangPx===0?'within-layout-box':maxRangeOverhangPx!==null&&maxRangeOverhangPx<=0.5?'subpixel-range-box-overhang':'range-box-overhang-without-clipping-evidence',
    valueHasScrollOverflow,valueOverflowClips,
    actualClippingEvidence:clipsText.length>0||valueOverflowClips,
    clippingAncestors:clipsText,
    locationTextWithinValue:textRects.length>0&&textRects.every(r=>r.left>=valueBox.left&&r.right<=valueBox.right&&r.top>=valueBox.top&&r.bottom<=valueBox.bottom),
    projectType:{label:projectType?.textContent??null,value:projectType?.nextElementSibling?.textContent??null},
    valueOverflow:style?{x:style.overflowX,y:style.overflowY,whiteSpace:style.whiteSpace,overflowWrap:style.overflowWrap,lineClamp:style.webkitLineClamp}:null,
    textRects,ancestors,cardRect:card?rect(card):null,cardScroll:{width:card?.scrollWidth??null,height:card?.scrollHeight??null,clientWidth:card?.clientWidth??null,clientHeight:card?.clientHeight??null},
    select:select?{ariaLabel:select.getAttribute('aria-label'),fitText:[...select.options].find(x=>x.value==='fit')?.textContent,visible:!!select.getClientRects().length}:null,
    button:fitButton?{text:fitButton.textContent,ariaLabel:fitButton.getAttribute('aria-label'),visible:!!fitButton.getClientRects().length}:null,
    budgetCard:{text:budgetCard?.innerText??null,visible:!!budgetCard?.getClientRects().length,moreVisible:!!budgetCard?.querySelector('header button')?.getClientRects().length},
    managerEditProfileVisible:!!editProfile?.getClientRects().length,
    timelineRange:timeline?{start:timeline.dataset.start,finish:timeline.dataset.finish}:null,
    document:{width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,clientWidth:document.documentElement.clientWidth,clientHeight:document.documentElement.clientHeight,devicePixelRatio}
   }
  },{locale:c.locale});
  const name=`overview-${c.width}x${c.height}-${c.locale}`;
  await page.screenshot({path:join(out,name+'.png'),fullPage:false});
  results.push({case:name,...snapshot,screenshot:join(out,name+'.png')});
  const receipt={sourceHead,baselineSourceHead:'a8f831f1620cd5e7a6589e4fe807f64a76efc203',syntheticOnly:true,results,pageErrors};
  await writeFile(join(out,name+'.json'),JSON.stringify(results.at(-1),null,2)+'\n');
  await writeFile(join(out,'observations.json'),JSON.stringify(receipt,null,2)+'\n');
  assert.equal(snapshot.locationText,location,'Location text must remain fully present in the DOM');
  assert.ok(snapshot.valueRect?.height>0,'Location value must have a visible layout box');
  assert.ok(snapshot.textRects.length>0,'Location must produce visible glyph boxes');
  assert.equal(snapshot.locationTextWithinValue,true,'Location glyphs must remain inside the location value box');
  assert.ok(snapshot.locationWidthRatio>=0.8,'Location value must use at least 80% of the client facts width');
  assert.ok(snapshot.valueClient.scrollWidth<=snapshot.valueClient.width,'Location value must not overflow horizontally');
  assert.ok(snapshot.cardScroll.width<=snapshot.cardScroll.clientWidth,'Client card must not overflow horizontally');
  assert.equal(snapshot.document.width,snapshot.document.clientWidth,'Overview must not create document-level horizontal overflow');
  assert.ok(snapshot.textRects.length<previousLocationLineCounts[name],'Long location must wrap to fewer lines than the reviewed baseline');
  assert.ok(snapshot.projectType.label&&snapshot.projectType.value==='Synthetic public building','Project type field and value must remain present');
  assert.ok(snapshot.budgetCard.visible&&snapshot.budgetCard.moreVisible&&snapshot.budgetCard.text.includes('420'),'Budget metric and its manager action must remain present');
  assert.equal(snapshot.managerEditProfileVisible,true,'Manager profile edit action must remain available');
  assert.ok(snapshot.select?.visible&&snapshot.button?.visible,'Both timeline range controls must be visible');
 }
 assert.deepEqual(pageErrors,[],'No browser page errors');
 await writeFile(join(out,'observations.json'),JSON.stringify({sourceHead,baselineSourceHead:'a8f831f1620cd5e7a6589e4fe807f64a76efc203',syntheticOnly:true,results,pageErrors},null,2)+'\n');
 console.log(JSON.stringify({status:'PASS',cases:results.map(x=>x.case),evidenceDirectory:out,labels:results.map(x=>({case:x.case,select:x.select?.fitText,button:x.button?.text})),pageErrors},null,2));
}finally{
 await browser.close();
}
