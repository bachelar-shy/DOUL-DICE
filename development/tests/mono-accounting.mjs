import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {csvRows} from '../services/project-execution/management-math.mjs';
import {randomUUID} from 'node:crypto';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1280,height:800}});p.setDefaultTimeout(6000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
  if(!['/management-ui.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 const id=randomUUID(),header='kind record_id contract_code direction date amount_minor currency scale tax_basis source_sha256 source_locator status parent_id second_parent_id revision project_id contract_id reference_code'.split(' ');
 const row=['invoice',randomUUID(),'A','payable','2026-12-12','630','VND',0,'net','d'.repeat(64),'X','unverified_report',randomUUID(),null,1,id,randomUUID(),'INV'];
 const csv=csvRows([header,row]);
 await p.goto('http://127.0.0.1/');
 await p.evaluate(async({id,csv})=>{
  const {createManagementUI}=await import('/management-ui.js');
  const panel=document.querySelector('main');window.csv=csv;
  const api=async(method,path)=>{
   if(method!=='GET'||window.deny)throw Error();
   if(path.endsWith('export'))return {csv:window.csv};
   if(path.endsWith('expense'))return {items:[]};
   return {contracts:[{contract_code:'ACC-01',amount_minor:'1000',direction:'payable',currency:'VND',amount_scale:0,outstanding_minor:'310',net_invoiced_minor:'630'}]}
  };
  const section=(node,t)=>{const box=document.createElement('section');box.textContent=t;node.append(box);return {box,header:box}};
  const table=(node,headers,rows)=>{const d=document.createElement('div');d.textContent=JSON.stringify([headers,rows]);node.append(d)};
  await createManagementUI({locale:'ko',api,path:(_,s)=>s,project:{id,code:'A'},section,table,panel,isValid:()=>true}).financial('financials');
 },{id,csv});
 assert.match(await p.locator('main').innerText(),/310/);
 const set=async data=>p.locator('input[type=file]').setInputFiles({name:'ledger.csv',mimeType:'text/csv',buffer:Buffer.from(data)});
 await set(csv.replace('"630"','"631"'));await p.getByText('일치 0 · 차이 1',{exact:true}).waitFor();
 const save=p.getByRole('button',{name:'검토 기록 저장'});
 const [download]=await Promise.all([p.waitForEvent('download'),save.click()]);
 const output=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.equal(output.differences[0].delta_minor,'1');assert.equal(output.posted,false);assert.equal(output.file_sha256.length,64);
 await set(csv);await p.getByText('일치 1 · 차이 0',{exact:true}).waitFor();
 await p.evaluate(()=>window.csv+=' ');await save.click();await p.getByText(/원장에 변경/).waitFor();
 await p.evaluate(()=>window.deny=true);await set(csv);await p.locator('input[type=file]').waitFor({state:'detached'});
 assert.doesNotMatch(await p.locator('main').innerText(),/310|630|ACC-01/);assert.deepEqual(errors,[]);
 console.log('PASS accounting browser compare, JSON review download, stale and revoked clearing');
}finally{await browser.close()}
