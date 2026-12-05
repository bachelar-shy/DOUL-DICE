import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v013-browser-'));let calls=0;
const svc=createDice({database:join(dir,'test.sqlite'),translationProvider:async(text,target)=>{
 calls++;
 await new Promise(r=>setTimeout(r,250));
 if(text==='QA fail')throw Error('Synthetic provider error');
 if(text==='QA echo')return {text,source:'unknown'};
 if(target==='ko'&&text==='도면 검토 회의')return {text,source:'ko'};
 return {text:target==='vi'?'Họp xem xét bản vẽ':'Drawing review meeting',source:'ko'}
}});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const p=await browser.newPage({viewport:{width:1440,height:900},locale:'ko-KR'});p.setDefaultTimeout(12000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base);await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>!entryPending&&translationEnabled&&readers.length===2);
 async function send(text){await p.locator('#text').fill(text);await p.locator('#send').click();const m=p.locator('.message').filter({hasText:text});await m.locator('.bubble').waitFor();return m}
 async function translate(m){await m.locator('.bubble').click({button:'right'});await p.locator('#message-menu').getByRole('menuitem',{name:'번역',exact:true}).click()}
 const same=await send('도면 검토 회의');await translate(same);
 await same.locator('.translation-state').getByText('이미 선택한 언어로 작성된 메시지입니다.',{exact:true}).waitFor();assert.equal(await same.locator('.translation-box').isVisible(),true);
 assert.equal(await same.locator('.translation-foot small').textContent(),'번역 · 한국어');
 await p.waitForFunction(()=>!syncing);
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await p.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'translation-unchanged.png')})}
 // The result is retained through ordinary social refresh. User may pick a different target.
 await p.evaluate(()=>refreshSocial());assert.equal(await same.locator('.translation-box').isVisible(),true);
 await same.locator('.translation-more').click();await same.getByRole('menuitem',{name:'언어 전환',exact:true}).click();await same.locator('[data-language=vi]').click();await same.locator('.translated-text').getByText('Họp xem xét bản vẽ',{exact:true}).waitFor();
 assert.equal(await same.locator('.translation-foot small').textContent(),'번역 · Tiếng Việt');assert.equal(await p.evaluate(()=>translationPref.target),'ko');
 await same.locator('.translation-more').click();await same.getByRole('menuitem',{name:'원문 숨기기',exact:true}).click();assert.equal(await same.locator('.bubble.translation-original-hidden').count(),1);
 await same.locator('.translation-more').click();await same.getByRole('menuitem',{name:'원문 보기',exact:true}).click();assert.equal(await same.locator('.bubble.translation-original-hidden').count(),0);
 const before=calls;await same.locator('.translation-more').click();await same.getByRole('menuitem',{name:'다시 번역',exact:true}).click();await same.locator('.translated-text').getByText('Họp xem xét bản vẽ',{exact:true}).waitFor();assert.equal(calls,before+1);
 if(process.env.DICE_UI_EVIDENCE)await p.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'translation-vietnamese.png')});
 const echo=await send('QA echo');await translate(echo);await echo.locator('.translation-state').getByText('번역 결과가 원문과 동일합니다.',{exact:true}).waitFor();assert.equal(await echo.locator('.bubble').isVisible(),true);
 const failure=await send('QA fail');await translate(failure);await failure.locator('.translation-error').getByText('번역을 사용할 수 없습니다',{exact:true}).waitFor();assert.equal(await failure.locator('.bubble').isVisible(),true);await failure.locator('.translation-more').click();assert.equal(await failure.getByRole('menuitem',{name:'다시 번역',exact:true}).isVisible(),true);
 await p.locator('#text').fill('도면 검토 회의');await p.locator('#draft-translate').click();await p.locator('#draft-translation-state').getByText('이미 선택한 언어로 작성된 메시지입니다.',{exact:true}).waitFor();assert.equal(await p.locator('#draft-translation-apply').isDisabled(),true);
 await p.locator('#draft-translation-target').selectOption('en');await p.locator('#draft-translation-result').getByText('Drawing review meeting',{exact:true}).waitFor();await p.locator('#draft-translation-apply').click();assert.equal(await p.locator('#text').inputValue(),'Drawing review meeting');
 assert.deepEqual(errors,[]);console.log('PASS same-language and unchanged outcome persists; per-message language selection; retry bypasses cache; error is visible; draft target selection and apply');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
