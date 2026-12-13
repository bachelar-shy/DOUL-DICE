import assert from 'node:assert/strict';
export async function checkMobileMeetings({browser,base,group,pass}){
 const context=await browser.newContext({locale:'en-US',viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
 try{
  await page.goto(base+'/android');await page.locator('[data-user=minh]').click();await page.locator('#mobile-global-nav').waitFor();
  await page.locator('#mobile-global-nav [data-module=more]').click();
  await page.locator('dialog.mob-sheet[open]').getByRole('button',{name:'Meetings',exact:true}).click();await page.locator('#mtg-center').waitFor();
  if(process.env.DICE_ANDROID_ROUND4==='1'){const guide=page.locator('.mob-coachmark[data-guide-key=feature-v1-meetings]');await guide.waitFor();await page.screenshot({path:'.data/mobile-host-check/round4/guide-feature-v1-meetings-en.png'});await guide.getByRole('button',{name:'Got it',exact:true}).click();await guide.waitFor({state:'hidden'});pass('round4_meeting_first_use_guide',{visible:true,acknowledged:true,real_meeting_module:true});}
  await page.locator('#mtg-room-picker').selectOption(group.id);
  await page.locator('#mtg-start-new').click();await page.locator('#mtg-preview-dialog[open]').waitFor();
  await page.evaluate(()=>window.diceMobileBack());await page.locator('#mtg-preview-dialog').waitFor({state:'hidden'});
  await page.locator('#mtg-schedule-new').click();await page.locator('#mtg-schedule-form').waitFor();
  const title='Android meeting schedule '+Date.now();await page.locator('#mtg-title').fill(title);await page.locator('#mtg-schedule-form button[type=submit]').click();
  await page.waitForFunction(async title=>{const r=await api('/api/meetings');return JSON.stringify(r).includes(title)},title);
  await page.screenshot({path:process.env.DICE_ANDROID_MEDIA_ROUND3==='1'?'.data/mobile-host-check/round3/07-meetings.png':'.data/mobile-host-check/07-meetings.png'});
  pass('android_phone_meeting_home_preview_schedule',{phone:true,realSharedAPI:true,syntheticFixture:true,mediaNotTested:true});
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
