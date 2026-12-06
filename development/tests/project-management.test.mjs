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
