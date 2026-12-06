import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {moneyValue,phaseEstimate,weeklyUtilization,csvRows,ratio} from '../services/project-execution/management-math.mjs';
import {contractSource,extractContract} from '../services/project-execution/contract-intake.mjs';
test('management money: exact minor units, missing rates, no zero denominator, large numbers',()=>{
 assert.equal(moneyValue(90,'1001'),'1502');assert.equal(moneyValue(1,null),null);assert.equal(moneyValue(0,null),'0');
 assert.equal(moneyValue(60,'900719925474099312345'),'900719925474099312345');assert.equal(ratio('1','0'),null);assert.equal(ratio('-25','100'),-25);
 assert.deepEqual(phaseEstimate({budget:{budget_minor:'3000',bill_rate_minor:'1000',cost_rate_minor:'500'},approved_minutes:90,planned_minutes:180}),{budget_minor:'3000',approved_minutes:90,planned_minutes:180,logged_value_minor:'1500',estimated_labor_cost_minor:'750',planned_labor_cost_minor:'1500',fee_used_percent:50,estimated_labor_margin_minor:'750'});
 assert.equal(phaseEstimate({budget:{budget_minor:'3000',bill_rate_minor:'1000'},approved_minutes:60}).estimated_labor_margin_minor,null)
});
test('workforce utilization distinguishes unknown availability, zero, approved vs planned',()=>{
 const days=Array.from({length:7},()=>({available_minutes:480,planned_minutes:240,approved_minutes:120}));
 assert.deepEqual(weeklyUtilization(days),{available_minutes:3360,planned_minutes:1680,approved_minutes:840,coverage_days:7,planned_percent:50,approved_project_percent:25});
 days[0].available_minutes=null;assert.equal(weeklyUtilization(days).planned_percent,null);
 assert.equal(weeklyUtilization([{available_minutes:0,planned_minutes:0,approved_minutes:0}]).approved_project_percent,null)
});
test('contract text extracts only explicit phase labels and preserves evidence hash; no invented rates',async()=>{
 const raw='  Agreement\nPhase: Basic design | 2026-12-10 | 2026-12-31 | VND 150000000\nPhase: Detailed design\nPhase: Invalid dates | 2026-12-31 | 2026-12-01\n  ';
 const s=await contractSource({format:'text',name:'Fixture',text:raw});assert.equal(s.sha256,createHash('sha256').update(raw).digest('hex'));
 const r=extractContract(s);assert.equal(r.candidates.length,3);assert.equal(r.candidates[0].amount_major,'150000000');assert.equal(r.candidates[0].source_line,2);assert.equal(r.candidates[1].start,null);assert.equal(r.candidates[2].finish,null);assert.equal(r.requires_review,true);
 await assert.rejects(contractSource({format:'pdf',name:'Fixture',base64:Buffer.from('not pdf').toString('base64')}),{status:400});
 await assert.rejects(contractSource({format:'text',name:'Fixture',text:raw,extra:'bad'}),{status:400})
});
test('accounting export escapes formula starts, quotes and delimiters',()=>{
 assert.equal(csvRows([['=1+1','a,"b"','  +1','-5','@SUM(A1)','simple']]),"\"'=1+1\",\"a,\"\"b\"\"\",\"'  +1\",\"'-5\",\"'@SUM(A1)\",\"simple\"\r\n")
});
test('local PDF extraction of a synthetic text-based contract',async t=>{
 const {existsSync}=await import('node:fs');
 if(!['/opt/homebrew/bin/pdftotext','/usr/bin/pdftotext','/usr/local/bin/pdftotext'].some(existsSync)){t.skip('pdftotext not installed');return}
 const content='BT /F1 12 Tf 30 740 Td (Phase: Basic design | 2026-12-10 | 2026-12-31 | VND 1000000) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 800 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(content)+' >>\nstream\n'+content+'\nendstream'];
 let doc='%PDF-1.4\n',offsets=[];
 for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(doc));doc+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=Buffer.byteLength(doc);doc+='xref\n0 '+(offsets.length+1)+'\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(offsets.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const bytes=Buffer.from(doc),source=await contractSource({format:'pdf',name:'synthetic.pdf',base64:bytes.toString('base64')});
 assert.equal(source.sha256,createHash('sha256').update(bytes).digest('hex'));assert.equal(extractContract(source).candidates[0].name,'Basic design');
});

test('cumulative performance: observed time, exact per-phase cumulative rounding, credit, unknown rates and currency',async()=>{
 const {cumulativePerformance}=await import('../services/project-execution/management-math.mjs');
 const phases=[{id:'p',forecast_start:'2026-01-01',forecast_finish:'2026-04-20'},{id:'q',forecast_start:null,forecast_finish:null}];
 const payload={currency:'VND',scale:0,budget_minor:'10000',bill_rate_minor:'1001'};
 const budgets=[{record_id:'p',payload},{record_id:'q',payload:{...payload,budget_minor:'20000',bill_rate_minor:'2000'}}];
 const work=[{phase_id:'p',month:'2026-01',approved_minutes:'1',planned_minutes:'60'},{phase_id:'p',month:'2026-02',approved_minutes:'1',planned_minutes:'30'},{phase_id:'q',month:'2026-03',approved_minutes:'60',planned_minutes:'0'}];
 const invoices=[{month:'2026-02',currency:'VND',scale:0,tax_basis:'net',net_minor:'1500'},{month:'2026-03',currency:'VND',scale:0,tax_basis:'net',net_minor:'-500'}];
 const input={phases,budgets,work,invoices,invoiceCoverage:true};
 const r=cumulativePerformance(input);
 assert.equal(r.budget_minor,'30000');assert.equal(r.planned_time_series_available,false);assert.equal(r.points.length,4);
 assert.deepEqual(r.points[1],{month:'2026-02',staffed_minutes:'90',logged_minutes:'2',staffed_minor:'1502',logged_minor:'33',invoiced_minor:'1500',scenario_fee_minor:null,scenario_hours_minutes:null});
 assert.equal(r.points.at(-1).logged_minor,'2033');assert.equal(r.points.at(-1).invoiced_minor,'1000');
 const missing=cumulativePerformance({...input,budgets:[budgets[0]]});assert.equal(missing.budget_minor,null);assert.equal(missing.points[1].logged_minor,'33');assert.equal(missing.points[2].logged_minor,null);assert.equal(missing.points[2].logged_minutes,'62');
 assert.equal(cumulativePerformance({...input,invoices:[{...invoices[0],currency:'USD'}]}).points[0].invoiced_minor,null);
 assert.equal(cumulativePerformance({...input,invoiceCoverage:false}).points.at(-1).invoiced_minor,null);
 assert.equal(cumulativePerformance({...input,maxMonths:2}).status,'range_exceeds_bound');
 assert.deepEqual(cumulativePerformance({phases:[],budgets:[],work:[],invoices:[],invoiceCoverage:false}).points,[]);
});

test('illustrative fee curve: full coverage, inclusive leap days, overlapping phases, exact minor units and no mutations',async()=>{
 const {cumulativePerformance}=await import('../services/project-execution/management-math.mjs');
 const phases=[{id:'p',forecast_start:'2028-02-28',forecast_finish:'2028-03-02'},{id:'q',forecast_start:'2028-03-01',forecast_finish:'2028-03-01'}];
 const budgets=[{record_id:'p',payload:{currency:'VND',scale:0,budget_minor:'1001'}},{record_id:'q',payload:{currency:'VND',scale:0,budget_minor:'100000000000000000001'}}];
 const input={phases,budgets,work:[],invoices:[],invoiceCoverage:false};
 const before=JSON.stringify(input),r=cumulativePerformance(input);
 assert.equal(JSON.stringify(input),before);
 assert.equal(r.planned_time_series_available,false);
 assert.equal(r.fee_scenario.available,true);
 assert.equal(r.fee_scenario.status,'illustrative_not_approved');
 assert.deepEqual(r.points.map(p=>p.scenario_fee_minor),['500','100000000000000001002']);
 assert.equal(r.points.at(-1).scenario_fee_minor,r.budget_minor);
 assert.equal(r.points[0].logged_minor,'0');
 const undated=cumulativePerformance({...input,phases:[phases[0],{...phases[1],forecast_start:null}]});
 assert.equal(undated.fee_scenario.status,'incomplete_dates');
 assert.ok(undated.points.every(p=>p.scenario_fee_minor===null));
 const reversed=cumulativePerformance({...input,phases:[phases[0],{...phases[1],forecast_start:'2028-03-02'}]});
 assert.equal(reversed.fee_scenario.available,false);
 const badDate=cumulativePerformance({...input,phases:[{...phases[0],forecast_start:'2028-02-30'},phases[1]]});
 assert.equal(badDate.fee_scenario.available,false);
 const missing=cumulativePerformance({...input,budgets:budgets.slice(0,1)});
 assert.equal(missing.fee_scenario.status,'incomplete_budget');
 const mixed=cumulativePerformance({...input,budgets:[budgets[0],{...budgets[1],payload:{...budgets[1].payload,currency:'USD'}}]});
 assert.equal(mixed.fee_scenario.available,false);
 assert.equal(cumulativePerformance({...input,maxMonths:1}).fee_scenario.available,false);
 const outside=cumulativePerformance({...input,work:[{phase_id:'p',month:'2028-01',approved_minutes:'0',planned_minutes:'0'},{phase_id:'q',month:'2028-04',approved_minutes:'0',planned_minutes:'0'}]});
 assert.equal(outside.points[0].scenario_fee_minor,'0');
 assert.equal(outside.points.at(-1).scenario_fee_minor,r.budget_minor);
});
test('saved team plan scenario: exact cumulative minutes, stale or missing plans never treated as zero',async()=>{
 const {cumulativePerformance}=await import('../services/project-execution/management-math.mjs');
 const phases=[{id:'p',forecast_start:'2028-02-28',forecast_finish:'2028-03-02'},{id:'q',forecast_start:'2028-03-01',forecast_finish:'2028-03-01'}];
 const budgets=phases.map(p=>({record_id:p.id,revision:2,payload:{currency:'VND',scale:0,budget_minor:'1000'}}));
 const teamPlans=[{phase_id:'p',budget_revision:2,items:[{planned_minutes:241}]},{phase_id:'q',budget_revision:'2',items:[{planned_minutes:120}]}];
 const input={phases,budgets,teamPlans,work:[],invoices:[],invoiceCoverage:false,projectBillable:false};
 const r=cumulativePerformance(input);assert.equal(r.hours_scenario.available,true);assert.deepEqual(r.points.map(p=>p.scenario_hours_minutes),['120','361']);assert.equal(r.project_charge_class,'nonbillable');assert.equal(r.planned_time_series_available,false);
 for(const [plans,status] of [[teamPlans.slice(0,1),'incomplete_team_plan'],[[{...teamPlans[0],budget_revision:1},teamPlans[1]],'stale_budget_revision'],[[{...teamPlans[0],items:[{planned_minutes:-1}]},teamPlans[1]],'invalid_team_plan'],[null,'unavailable']]){
  const v=cumulativePerformance({...input,teamPlans:plans});assert.equal(v.hours_scenario.status,status);assert.ok(v.points.every(p=>p.scenario_hours_minutes===null))
 }
 assert.equal(cumulativePerformance({...input,projectBillable:null}).project_charge_class,'unknown');
 assert.equal(cumulativePerformance({...input,projectBillable:true}).project_charge_class,'billable');
 const empty=cumulativePerformance({...input,teamPlans:teamPlans.map(x=>({...x,items:[]}))});assert.equal(empty.hours_scenario.available,true);assert.equal(empty.points.at(-1).scenario_hours_minutes,'0');
});
