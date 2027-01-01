import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { CSRF, ORIGIN, WORK_DATE, grant, harness } from './fixtures.mjs';

const {handler,api}=harness();
const playwrightPath=process.env.DICE_PLAYWRIGHT_PATH;
if (!playwrightPath) throw new Error('Set DICE_PLAYWRIGHT_PATH to the approved existing Playwright ESM entry.');
const {chromium}=await import(pathToFileURL(playwrightPath));
assert.equal((await api('/grant',{actor:'owner',body:grant()})).status,200);
const browser=await chromium.launch({headless:true,args:['--single-process','--disable-gpu']});
try {
  const context=await browser.newContext({viewport:{width:1240,height:800},serviceWorkers:'block'});
  const browserToken='a'.repeat(64);
  await context.addInitScript(token=>sessionStorage.setItem('dice.web.session.v1',token),browserToken);
  const page=await context.newPage();
  const errors=[];
  const requested=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*', async route=>{
    const req=route.request();
    if (!req.url().startsWith(ORIGIN+'/')) return route.abort();
    requested.push(req.url());
    if (new URL(req.url()).pathname.startsWith('/api/') && req.headers().authorization!=='Bearer '+browserToken)
      return route.fulfill({status:401,contentType:'application/json',body:'{"error":"sign_in_required"}'});
    const headers={...req.headers(),'x-fixture-actor':'employee'};
    const options={method:req.method(),headers};
    if (req.method()==='POST') options.body=req.postData();
    const res=await handler(new Request(req.url(),options));
    if (!res) return route.abort();
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  await page.goto(ORIGIN+'/workplace/leave');
  assert.equal(await page.getByRole('link',{name:'근태 (Attendance)'}).getAttribute('href'),'/?nav=workplace');
  assert.equal(await page.getByRole('link',{name:'DICE 홈'}).getAttribute('href'),'/');
  await page.locator('#balances li').filter({hasText:'3840'}).waitFor();
  for (const [lang,title] of [['en','My leave'],['vi','Nghỉ phép của tôi'],['ko','내 휴가']]) {
    await page.locator('#language').selectOption(lang);
    await page.getByRole('heading',{name:title,exact:true}).waitFor();
    await page.locator('#balances li').filter({hasText:'3840'}).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
  }
  await page.locator('#application input[name=from]').fill(WORK_DATE);
  await page.locator('#application input[name=to]').fill(WORK_DATE);
  await page.locator('#application select[name=unit]').selectOption('pm');
  await page.getByRole('button',{name:'차감 미리보기',exact:true}).click();
  await page.locator('#estimate').filter({hasText:'240'}).waitFor();
  await page.getByRole('button',{name:'초안 저장',exact:true}).click();
  await page.locator('#requests').getByRole('button',{name:'제출',exact:true}).click();
  await page.locator('#requests').getByText('결재 대기',{exact:true}).waitFor();
  const s=(await api('/self')).data;
  assert.equal(s.balances[0].reservedMinutes,240);
  const item=s.requests[0];
  assert.equal((await api('/approve',{actor:'reviewer',body:{requestId:item.id,version:item.version}})).status,200);
  await page.reload();
  await page.locator('#requests').getByText('승인됨',{exact:true}).waitFor();
  await page.locator('#team input[name=from]').fill(WORK_DATE);
  await page.locator('#team input[name=to]').fill(WORK_DATE);
  await page.locator('#team').getByRole('button',{name:'조회'}).click();
  await page.locator('#team-list li').filter({hasText:'13:00–17:00'}).waitFor();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  assert.equal(requested.some(url=>url.includes('/workplace/attendance')),false);
  assert.deepEqual(errors,[]);
  console.log('Chromium PASS: Korean/English/Vietnamese, 240-minute preview, draft/submit, approval display, team view, 390px layout, navigation and existing DICE Bearer reuse, synthetic route only.');
} finally {
  await browser.close();
}
