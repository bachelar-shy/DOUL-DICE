import assert from 'node:assert/strict';
import {monthPeriod} from '../apps/web/project-execution/rea-workflows.js';
export async function checkReaWorkflowsBrowser({memberPage:p,adminPage:a}){
 const root=page=>page.locator('#phase2-workspace.dice-execution');
 const nav=(page,k)=>root(page).locator('[data-rea-view='+k+']');
 const dialog=page=>root(page).locator('.rea-record-dialog');
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const d=monthPeriod(date).start;
 const week=new Date(date+'T00:00:00Z');week.setUTCDate(week.getUTCDate()-((week.getUTCDay()+6)%7));const weekStart=week.toISOString().slice(0,10);
 const clickLog=[];const click=async(target,label)=>{await target.click();clickLog.push(label)};
 const capture=async(page,name)=>{if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/'+name+'.png'})};
 await click(nav(p,'portfolio'),'portfolio');
 const portfolio=root(p).locator('.rea-portfolio');await portfolio.waitFor();await portfolio.getByRole('button',{name:'SETUP-UI · Setup browser fixture',exact:true}).waitFor();
 assert.equal(await nav(p,'review').isVisible(),false);assert.equal(await nav(p,'reservations').isVisible(),false);
 await capture(p,'dice-portfolio');
 await click(nav(p,'timesheet'),'timesheet');const cell=root(p).getByRole('button',{name:'SETUP-UI '+d+' Add hours',exact:true});
 await click(cell,'date cell');await dialog(p).getByLabel('Hours (H:MM)',{exact:true}).fill('2:30');
 await dialog(p).getByLabel('Description (optional)',{exact:true}).fill('REA workflow browser fixture');
 await capture(p,'dice-time-entry');
 await click(dialog(p).getByRole('button',{name:'Save draft',exact:true}),'save draft');await dialog(p).waitFor({state:'detached'});await cell.waitFor();assert.equal(await cell.innerText(),'2:30');assert.equal(await cell.getAttribute('data-state'),'draft');
 await capture(p,'dice-timesheet');
 // Manager cannot see the member's draft.
 await click(nav(a,'review'),'manager review');await root(a).locator('.rea-toolbar select[aria-label=Status]').waitFor();
 await root(a).getByText('No reviewable records',{exact:true}).or(root(a).locator('.rea-review')).first().waitFor();
 assert.equal(await root(a).getByText('REA workflow browser fixture',{exact:true}).count(),0);
 await click(cell,'reopen date');await click(dialog(p).getByRole('button',{name:'Submit hours',exact:true}),'submit draft');await click(dialog(p).getByRole('button',{name:'Submit hours',exact:true}),'confirm submit');await dialog(p).waitFor({state:'detached'});await cell.waitFor();assert.equal(await cell.getAttribute('data-state'),'submitted');
 await click(root(a).locator('header').getByRole('button',{name:'Refresh',exact:true}),'refresh review');const row=root(a).locator('.rea-review tr').filter({hasText:'REA workflow browser fixture'});await row.waitFor();
 await row.getByRole('checkbox').check();await capture(a,'dice-hours-review');
 await click(root(a).getByRole('button',{name:'Approve selected hours',exact:true}),'approve selection');await dialog(a).getByLabel('Review reason',{exact:true}).fill('Reviewed fixture hours');
 await click(dialog(a).getByRole('button',{name:'Confirm',exact:true}),'confirm review');await dialog(a).waitFor({state:'detached'});await root(a).getByText('Review results · Succeeded 1 / Failed 0',{exact:true}).waitFor();
 await click(root(p).locator('header').getByRole('button',{name:'Refresh',exact:true}),'refresh timesheet');await cell.waitFor();assert.equal(await cell.getAttribute('data-state'),'approved');
 // Selected project and person are context; week-cell add uses existing daily allocation API.
 await click(root(a).locator('.execution-project-row').filter({hasText:'SETUP-UI'}),'select project');await click(nav(a,'reservations'),'resource planner');
 const reservation=root(a).getByRole('button',{name:'Fixture worker '+weekStart+' Reserve hours',exact:true});await reservation.waitFor();assert.match(await reservation.innerText(),/Unknown/);
 await click(reservation,'week cell');await dialog(a).getByLabel('Hours (H:MM)',{exact:true}).fill('3:00');
 await capture(a,'dice-reserve-entry');await click(dialog(a).getByRole('button',{name:'Reserve hours',exact:true}),'save reservation');await dialog(a).waitFor({state:'detached'});await reservation.waitFor();assert.match(await reservation.innerText(),/3:00/);await capture(a,'dice-reservations');
 await p.setViewportSize({width:1000,height:760});assert.equal(await root(p).evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);await p.setViewportSize({width:1500,height:900});
 console.log('PASS REA_F01_F03 portfolio, monthly cell draft/submit, manager review, role restrictions, weekly reservation readback; synthetic explicit actions='+clickLog.length);
 console.log('REA_ACTION_TRACE '+JSON.stringify(clickLog))
}
