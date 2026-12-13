import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const code=await readFile(new URL('../apps/web/project-execution/utilization-ui.js',import.meta.url),'utf8');
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try {
 const page=await browser.newPage();
 await page.route('**/*',route=>route.abort());
 await page.setContent('<main></main>');
 await page.evaluate(async source=>{
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  const {drawMonthlyUtilization}=await import(url);
  URL.revokeObjectURL(url);
  const state={utilMonth:'2026-10',utilCount:3};
  const row={approved_minutes:120,billable_minutes:60,nonbillable_minutes:30,unknown_minutes:30,available_minutes:240,approved_utilization_percent:50,coverage_days:31,calendar_days:31};
  const data={scope:'own_active_accessible_projects',authorized_people:1,totals:row,rows:[
   {...row,month:'2026-10'},
   {...row,month:'2026-11',approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,approved_utilization_percent:0},
   {...row,month:'2026-12',approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:null,coverage_days:0,approved_utilization_percent:null}
  ]};
  data.totals={...row,coverage_days:62,calendar_days:93,available_minutes:null,approved_utilization_percent:null};
  data.personal_logged={basis:'own_nonvoid_active_current_project_flags',totals:{logged_minutes:240,billable_minutes:180,nonbillable_minutes:60,unclassified_minutes:0,utilization_percent:75},rows:[]};
  window.requests=[];
  data.personal_logged.rows=data.rows.map((r,i)=>({...data.personal_logged.totals,month:r.month,...(i?{logged_minutes:0,billable_minutes:0,nonbillable_minutes:0,utilization_percent:null}:{})}));
  await drawMonthlyUtilization(document.querySelector('main'),{
   api:async(method,query)=>{
    requests.push(query);
    if(requests.length===1||requests.length>2)return data;
    return new Promise(resolve=>window.finish=()=>resolve({...data,scope:'granted_active_project_aggregate'}));
   },path:'/report',locale:'en',localDate:'2026-12-12',state,table:(parent,labels,rows)=>parent.append(rows.flat().join(" ")),isValid:()=>true
  });
 },code);
 const chart=page.locator('.mono-util-month-chart');
 const scope=page.getByLabel('Workforce scope');
 const month=page.locator('input[type=month]');
 const submit=page.locator('form button');
 const detail=page.locator('.mono-util-point-detail');
 assert.equal(await chart.count(),1);
 const logged=page.locator('.mono-util-logged');
 assert.match(await logged.locator('summary').textContent(),/75%/);
 await logged.locator('summary').click();
 assert.match(await logged.innerText(),/2026-10 4 3 1 0 75%.*2026-11 0 0 0 0 Unknown/);
 assert.equal(await page.getByLabel('Months',{exact:true}).locator('option').count(),12);
 console.log('PASS G13 personal logged rate, monthly breakdown, missing data, 1–12 month control');
 assert.equal(await page.locator('[data-month="2026-11"] [data-rate="0"]').count(),1);
 assert.equal(await page.locator('[data-month="2026-12"] [data-rate]').count(),0);
 await page.locator('[data-month="2026-10"] .mono-util-hit').hover();
 assert.match(await detail.textContent(),/2026-10.*50%/);
 await page.locator('[data-month="2026-12"]').focus();
 assert.match(await detail.textContent(),/2026-12.*Unknown/);
 console.log('PASS zero, unavailable capacity, positive series, pointer and keyboard detail');
 await month.fill('');
 await scope.selectOption('granted');
 assert.equal(await logged.count(),0);
 assert.equal(await chart.count(),0,'old personal metrics must clear even when the new date is invalid');
 assert.equal(await page.evaluate(()=>requests.length),1);
 await month.fill('2026-09');
 await submit.click();
 assert.ok(await submit.isDisabled());
 await month.fill('');
 await scope.selectOption('own');
 assert.ok(await submit.isEnabled(),'an invalid date must not leave the form disabled');
 await page.evaluate(async()=>{finish();await new Promise(r=>setTimeout(r,0))});
 assert.equal(await chart.count(),0,'late response must not repopulate a different scope');
 console.log('PASS invalid period, scope change, late response, submit recovery');
 await month.fill('2026-10');
 await scope.selectOption('organization');
 await page.getByText('Unavailable or changed. Refresh and review.',{exact:true}).waitFor();
 assert.equal(await chart.count(),0,'a personal payload must not be rendered for an organization request');
 await scope.selectOption('own');
 await chart.waitFor();
 assert.equal(await page.evaluate(()=>requests.length),4);
 assert.match(await page.evaluate(()=>requests.at(-1)),/startMonth=2026-10&months=3&scope=own$/);
 await page.getByLabel('Months',{exact:true}).selectOption('6');
 assert.equal(await chart.count(),0,'unapplied month count must not display previous totals');
 assert.equal(await page.locator('[data-metric]').count(),0);
 assert.equal(await page.evaluate(()=>requests.length),4);
 console.log('PASS mismatched scope rejected, own data restored, count edit invalidates totals without a request');
} finally {await browser.close()}
