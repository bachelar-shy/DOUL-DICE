import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-panel-browser-'));const svc=createDice({database:join(dir,'test.sqlite')});
let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const context=await browser.newContext({locale:"en-US",colorScheme:"light",viewport:{width:1440,height:900}});const page=await context.newPage();
 async function login(){await page.goto(base);await page.getByRole('button',{name:'Continue as Minh'}).click();await page.locator('#roomname').getByText('General',{exact:true}).waitFor();}
 async function width(sel){return (await page.locator(sel).boundingBox()).width}
 async function drag(sel,dx){const b=await page.locator(sel).boundingBox();await page.mouse.move(b.x+b.width/2,b.y+100);await page.mouse.down();await page.mouse.move(b.x+b.width/2+dx,b.y+100,{steps:10});await page.mouse.up()}
 await login();await page.locator('#text').fill('Draft survives both dividers');
 const a=await width('.rail'),b=await width('.sidebar'),c=await width('.chat');
 await drag('#nav-divider',50);
 assert.ok(Math.abs(await width('.rail')-a-50)<=1);assert.ok(Math.abs(await width('.sidebar')-b)<=1);
 assert.ok(Math.abs(await width('.chat')-c+50)<=1);
 await drag('#list-divider',80);
 assert.ok(Math.abs(await width('.rail')-a-50)<=1);assert.ok(Math.abs(await width('.sidebar')-b-80)<=1);
 assert.equal(await page.locator('#text').inputValue(),'Draft survives both dividers');
 await page.setViewportSize({width:681,height:600});
 assert.ok(await width('.chat')>=265);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.setViewportSize({width:1440,height:900});
 assert.ok(Math.abs(await width('.rail')-a-50)<=1);assert.ok(Math.abs(await width('.sidebar')-b-80)<=1);
 assert.equal(await page.locator('#text').inputValue(),'Draft survives both dividers');
 await login();
 assert.ok(Math.abs(await width('.rail')-a-50)<=1);assert.ok(Math.abs(await width('.sidebar')-b-80)<=1);
 await page.locator('#list-divider').focus();await page.keyboard.press('ArrowLeft');
 assert.ok(Math.abs(await width('.sidebar')-b-68)<=1);
 await page.locator('#list-divider').focus();await page.keyboard.press('Home');
 assert.ok(Math.abs(await width('.sidebar')-b)<=1);
 const expanded=await width('.rail');
 await drag('#nav-divider',-400);
 assert.equal(await width('.rail'),48);
 assert.equal(await page.locator('#app').getAttribute('data-rail-compact'),'true');
 assert.equal(await page.locator('#nav-messages span').first().isVisible(),false);
 assert.ok(await page.locator('#nav-messages svg').isVisible());
 assert.ok(await page.locator('#rail-profile').isVisible()&&await page.locator('#nav-create').isVisible());
 assert.equal(await page.locator('#rail-search').getAttribute('aria-label'),'Search');
 assert.ok(await page.locator('#nav-contacts').isVisible());
 await page.locator('#nav-contacts').click();await page.locator('#nav-messages').click();
 await login();assert.equal(await width('.rail'),48);
 await drag('#nav-divider',expanded-48);
 assert.ok(Math.abs(await width('.rail')-expanded)<=1);
 assert.equal(await page.locator('#app').getAttribute('data-rail-compact'),'false');
 assert.ok(await page.locator('#nav-messages span').first().isVisible());
 console.log('PASS independent dividers, responsive bounds, retained draft, restored preferences, keyboard resizing and FB-0003 compact rail');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true});}
