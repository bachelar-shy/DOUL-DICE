import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const folder=await mkdtemp(join(tmpdir(),'dice-profile-'));
const app=createDice({database:join(folder,'fixture.sqlite')});
let browser;
try{
 const base=await app.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({locale:'en-US',viewport:{width:1400,height:900}});
 const b=await browser.newPage({locale:'en-US',viewport:{width:1400,height:900}});
 async function login(page,name){
  await page.goto(base);
  await page.getByRole('button',{name:'Continue as '+name}).click();
  await page.locator('#app').waitFor();
 }
 async function editor(){
  await a.locator('#rail-profile').click();
  await a.locator('#my-profile-open').click();
  await a.locator('#profile-name').waitFor();
  await a.locator('#profile-save:enabled').waitFor();
 }
 await Promise.all([login(a,'Minh'),login(b,'Jiwon')]);
 await b.locator('#nav-contacts').click();
 await editor();
 await a.locator('#profile-name').fill('Minh QA profile');
 await a.locator('#profile-bio').fill('Architecture coordination');
 const png=await a.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=160;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#4096b2';ctx.fillRect(0,0,320,160);ctx.fillStyle='#ee5533';ctx.fillRect(0,0,160,160);ctx.fillStyle='#1d8b46';ctx.fillRect(160,0,160,80);
  return canvas.toDataURL().split(',')[1];
 });
 await a.locator('#profile-photo-edit').click();const [chooser]=await Promise.all([a.waitForEvent('filechooser'),a.locator('#profile-crop-upload').click()]);await chooser.setFiles({name:'qa-profile.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 const crop=a.locator('#profile-crop-dialog');await crop.waitFor();await a.locator('#profile-crop-apply:enabled').waitFor();const initial=await a.locator('#profile-crop-canvas').evaluate(el=>el.toDataURL());await a.locator('#profile-crop-plus').click();await a.locator('#profile-crop-rotate').click();const box=await a.locator('#profile-crop-canvas').boundingBox();await a.mouse.move(box.x+box.width/2,box.y+box.height/2);await a.mouse.down();await a.mouse.move(box.x+box.width*.65,box.y+box.height*.62,{steps:5});await a.mouse.up();const adjusted=await a.locator('#profile-crop-canvas').evaluate(el=>el.toDataURL());assert.notEqual(adjusted,initial);await a.locator('#profile-crop-reset').click();assert.equal(await a.locator('#profile-crop-canvas').evaluate(el=>el.toDataURL()),initial);await a.locator('#profile-crop-plus').click();await a.locator('#profile-crop-rotate').click();const expected=await a.locator('#profile-crop-canvas').evaluate(el=>el.toDataURL());const [invalidChooser]=await Promise.all([a.waitForEvent('filechooser'),a.locator('#profile-crop-upload').click()]);await invalidChooser.setFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('not an image')});await a.locator('#profile-crop-error').getByText('Invalid profile photo').waitFor();assert.equal(await a.locator('#profile-crop-canvas').evaluate(el=>el.toDataURL()),expected);await a.locator('#profile-crop-apply').click();await crop.waitFor({state:'hidden'});await a.locator('#profile-photo-preview img').waitFor();assert.equal(await a.locator('#profile-photo-preview img').evaluate(async img=>{await img.decode();return img.naturalWidth}),512);assert.match(await a.locator('#profile-photo-preview img').getAttribute('src'),/^blob:/);
 const geom=await a.locator('#my-profile-dialog').evaluate(el=>{const b=s=>el.querySelector(s).getBoundingClientRect(),f=b('.dialog-foot'),p=b('#profile-photo-preview'),c=b('#profile-cancel'),save=b('#profile-save'),d=el.getBoundingClientRect();return {width:d.width,avatar:[p.width,p.height],cancelHeight:c.height,saveHeight:save.height,footerRight:f.right,saveRight:save.right,gap:save.left-c.right}});assert.equal(geom.width,400);assert.deepEqual(geom.avatar,[56,56]);assert.ok(geom.cancelHeight>=32&&geom.saveHeight>=32&&geom.footerRight-geom.saveRight>=15&&geom.gap>=7,JSON.stringify(geom));console.log('PROFILE_GEOMETRY '+JSON.stringify(geom));if(process.env.DICE_PROFILE_CAPTURE_DIR)await a.screenshot({path:process.env.DICE_PROFILE_CAPTURE_DIR+'/profile-editor.png'});

 await a.locator('#profile-save').click();
 await a.locator('#my-profile-dialog').waitFor({state:'hidden'});
 await a.locator('#rail-profile img').waitFor();
 await b.locator('#contact-directory [data-profile-avatar=minh] img').first().waitFor();
 const directory=await b.evaluate(()=>api('/api/directory'));
 assert.equal(directory.people.find(p=>p.id==='minh').bio,'Architecture coordination');
 assert.equal((await fetch(base+'/api/people/minh/avatar')).status,401);
 const bad=await a.evaluate(async()=>{
  try{await api('/api/me/profile','POST',{name:'Bad photo test',bio:'',avatar:btoa('<svg/>')});return true}
  catch{return false}
 });
 assert.equal(bad,false);
 await editor();
 assert.equal(await a.locator('#profile-name').inputValue(),'Minh QA profile');await a.locator('#profile-photo-preview img').waitFor();await a.locator('#profile-photo-edit').click();await a.locator('#profile-crop-apply:enabled').waitFor();assert.equal(await a.locator('#profile-crop-canvas').evaluate(el=>el.toDataURL()),expected);await a.locator('#profile-crop-rotate').click();await a.locator('#profile-crop-cancel').click();await crop.waitFor({state:'hidden'});await a.locator('#profile-save:enabled').waitFor();await a.locator('#profile-photo-edit').click();await a.locator('#profile-crop-apply:enabled').waitFor();assert.equal(await a.locator('#profile-crop-canvas').evaluate(el=>el.toDataURL()),expected);await a.setViewportSize({width:390,height:660});assert.equal(await crop.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.getBoundingClientRect().left>=0),true);if(process.env.DICE_PROFILE_CAPTURE_DIR)await a.screenshot({path:process.env.DICE_PROFILE_CAPTURE_DIR+'/profile-crop.png'});await a.locator('#profile-crop-cancel').click();await a.setViewportSize({width:1400,height:900});

 await a.locator('#profile-photo-remove').click();
 await a.locator('#profile-save').click();
 await a.locator('#my-profile-dialog').waitFor({state:'hidden'});
 await a.locator('#rail-profile img').waitFor({state:'detached'});
 await b.locator('#contact-directory [data-profile-avatar=minh] img').first().waitFor({state:'detached'});
 await login(a,'Minh');
 assert.match(await a.locator('#user').textContent(),/Minh QA profile/);
 console.log('PASS passwordless fixture sign-in name, own profile save, two-session avatar, removal, invalid uploads and authenticated access');
}finally{
 if(browser)await browser.close();
 await app.close();
 await rm(folder,{recursive:true,force:true});
}

