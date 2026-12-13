import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-directory-browser-'));
const svc=createDice({database:join(dir,'test.sqlite')});
let browser;
try{
 const base=await svc.start();
 async function request(path,{token='',body,expected=200}={}){
  const res=await fetch(base+path,{method:body?'POST':'GET',headers:{
   ...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})
  },body:body?JSON.stringify(body):undefined});
  assert.equal(res.status,expected,path);
  return res.json();
 }
 const {token}=await request('/api/dev/login',{body:{user:'minh'}});
 const group=(await request('/api/rooms',{token,body:{kind:'group',name:'Fixture authorized design group',members:['jiwon']},expected:201})).room;
 const department=(await request('/api/admin/departments',{token,body:{action:'create',name:'Engineering'}}))
  .departments.find(d=>d.name==='Engineering');
 for(let i=2;i<=5;i++)await request('/api/admin/departments',{token,body:{action:'create',name:'Synthetic peer department '+i}});
 const name='Tổ công trình';
 const child=(await request('/api/admin/departments',{token,body:{action:'create',name,parent_id:department.id}}))
  .departments.find(d=>d.name===name);
 await request('/api/admin/employees',{token,body:{action:'profile',id:'jiwon',department_id:child.id,job_title:'Design Lead'}});
 const {people,departments}=await request('/api/directory',{token});
 assert.equal(departments.find(d=>d.id===child.id).parent_id,department.id);
 assert.equal(people.find(p=>p.id==='jiwon').job_title,'Design Lead');

 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const page=await browser.newPage({locale:'en-US',viewport:{width:1788,height:653}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 await page.getByRole('button',{name:'Continue as Minh',exact:true}).click();
 await page.locator('#text').waitFor();
 const draft='[DICE REA draft check 2026-12-02]';
 await page.locator('#text').fill(draft);
 const initialDraft=await page.locator('#text').inputValue();
 const observations={viewport:[1788,653],draft:{input:initialDraft,bytes:[Buffer.byteLength(initialDraft,'utf8')]},org:[]};

 await page.locator('#nav-contacts').click();
 const heading=page.locator('#directory-title'),pane=page.locator('.directory-workspace');
 await page.getByRole('button',{name:'Open Engineering',exact:true}).waitFor();
 assert.equal(await heading.textContent(),'Organization');
 assert.equal(await page.locator('.chat').isVisible(),false);
 observations.org.push(await page.locator('#contact-directory .directory-department[data-department]').count());
 const leaf=page.getByRole('button',{name:'Open Synthetic peer department 2',exact:true});
 await leaf.click();
 assert.equal(await heading.textContent(),'Synthetic peer department 2');
 observations.org.push(await page.locator('#contact-directory .directory-department[data-department]').count());
 await page.getByRole('button',{name:'Back to Organization',exact:true}).click();
 observations.org.push(await page.locator('#contact-directory .directory-department[data-department]').count());
 assert.deepEqual(observations.org,[5,0,5]);
 assert.equal(await leaf.evaluate(el=>document.activeElement===el),true);
 assert.ok((await pane.boundingBox()).width>500);

 await page.getByRole('button',{name:'Open Engineering',exact:true}).click();
 assert.equal(await heading.textContent(),'Engineering');
 await page.getByRole('button',{name:'Open '+name,exact:true}).click();
 const contact=page.getByRole('button',{name:'Open Jiwon',exact:true});
 await contact.waitFor();
 assert.equal(await heading.textContent(),name);
 assert.equal(await page.getByRole('button',{name:'Back to Engineering'}).isVisible(),true);
 await contact.click();
 const dialog=page.getByRole('dialog',{name:'Jiwon'});
 await dialog.waitFor();
 assert.equal(await dialog.getByText('Design Lead · '+name,{exact:true}).isVisible(),true);
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await contact.evaluate(el=>document.activeElement===el),true);

 await page.getByRole('button',{name:'Back to Engineering'}).click();
 assert.equal(await heading.textContent(),'Engineering');
 assert.equal(await page.getByRole('button',{name:'Open '+name,exact:true}).evaluate(el=>document.activeElement===el),true);
 await page.locator('#contact-filter').fill(name.normalize('NFD').toUpperCase());
 assert.equal(await heading.textContent(),'Search results');
 await page.getByRole('button',{name:'Chat with Jiwon'}).waitFor();
 await page.locator('#contact-filter').fill('absent from this directory');
 await page.getByText('No contacts found',{exact:true}).waitFor();

 await page.getByRole('button',{name:'All members',exact:true}).click();
 assert.equal(await heading.textContent(),'All members');
 await page.getByRole('button',{name:'Chat with Jiwon'}).waitFor();
 // Complete the same-width original draft replay before other navigation.
 await page.locator('#contacts-back').click();
 const returnedDraft=await page.locator('#text').inputValue();
 assert.equal(returnedDraft,initialDraft);
 observations.draft.returned=returnedDraft;observations.draft.bytes.push(Buffer.byteLength(returnedDraft,'utf8'));
 await page.locator('#text').fill('');
 observations.draft.cleared=await page.locator('#text').inputValue();observations.draft.bytes.push(Buffer.byteLength(observations.draft.cleared,'utf8'));
 assert.equal(observations.draft.cleared,'');
 console.log('EVIDENCE_252_DIRECTORY_DRAFT '+JSON.stringify(observations));
 await page.locator('#text').fill(draft);await page.locator('#nav-contacts').click();await page.getByRole('button',{name:'All members',exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 assert.equal(await pane.isVisible(),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
 await page.locator('#contacts-back').click();
 assert.equal(await page.locator('#contacts-panel').isVisible(),false);
 assert.equal(await page.locator('#text').inputValue(),draft);

 await page.setViewportSize({width:1280,height:800});
 await page.locator('#nav-contacts').click();
 await page.getByRole('button',{name:'My Groups',exact:true}).click();
 assert.equal(await heading.textContent(),'My Groups');
 await page.locator('#contact-filter').fill('not an existing group');await page.getByText('No groups found',{exact:true}).waitFor();
 await page.locator('#contact-filter').fill('design group');
 await page.getByRole('button',{name:'Open '+group.name,exact:true}).click();
 await page.locator('#roomname').getByText(group.name,{exact:true}).waitFor();
 await page.locator('#nav-contacts').click();
 await page.getByRole('button',{name:'All members',exact:true}).click();
 await page.getByRole('button',{name:'Chat with Jiwon'}).click();
 await page.locator('#roomname').getByText('Jiwon',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS contacts organization, department back and focus, member profile, NFC search, narrow layout, draft preservation and direct conversation');
}finally{
 if(browser)await browser.close();
 await svc.close();await rm(dir,{recursive:true,force:true});
}
