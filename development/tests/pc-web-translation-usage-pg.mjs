// Disposable PG17, synthetic accounts and provider receipts only.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {makeOpenAITranslationProvider} from '../services/openai-translation.mjs';
import {createTranslationUsageMeter} from '../services/translation-usage.mjs';
import {withIsolatedPcWebDatabase} from './pc-web-ci-db-bridge.mjs';
const dir=await mkdtemp(join(tmpdir(),'dice-cost-qa-')),db=join(dir,'identity.sqlite');
const checks=[],pass=x=>{checks.push(x);console.log('PASS '+x)};
const clock=()=>new Date();
const password=randomBytes(24).toString('hex');
const people=[['cost-staff','Cost Staff','member'],['cost-other','Cost Other','member'],['cost-admin','Cost Administrator','super_admin'],['cost-it','Cost IT','it_admin']];
let svc,browser,seed;
try{
 await withIsolatedPcWebDatabase('/Users/automation/.colima/doul-ci/docker.sock',async({pool,openPool})=>{
  try{
   for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql'])await pool.query(await readFile(new URL('../infra/postgres/'+f,import.meta.url),'utf8'));
   const pw=randomBytes(24).toString('hex');
   await pool.query("CREATE ROLE dice_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '"+pw+"'; GRANT USAGE ON SCHEMA public TO dice_runtime; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO dice_runtime; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO dice_runtime");
   const runtime=openPool('dice_runtime',pw);
   const missing=createTranslationUsageMeter(runtime);
   assert.equal(await missing.start(),false);assert.equal((await missing.status()).available,false);
   await pool.query(await readFile(new URL('../infra/postgres/translation-usage-v1.sql',import.meta.url),'utf8'));
   await pool.query(await readFile(new URL('../infra/postgres/message-translation-cache-v1.sql',import.meta.url),'utf8'));
   const {rows:[rights]}=await pool.query("SELECT has_table_privilege('dice_runtime','public.dice_translation_usage_daily','SELECT,INSERT,UPDATE') AS ok,NOT has_table_privilege('dice_runtime','public.dice_translation_usage_daily','DELETE') AS no_delete,NOT has_table_privilege('public','public.dice_translation_usage_daily','SELECT') AS private");
   assert.ok(rights.ok&&rights.no_delete&&rights.private);
   const columns=(await pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='dice_translation_usage_daily' ORDER BY ordinal_position")).rows.map(x=>x.column_name);
   assert.deepEqual(columns,['day','model','pricing_revision','started','reported','priced','api_failures','input_tokens','cached_input_tokens','output_tokens','estimated_nano_usd','created_at','updated_at']);
   pass('additive private aggregate table; no employee or message content; missing schema explicit');
   // Day boundary and month attribution: use an isolated test clock; then
   // remove only the synthetic aggregate rows before ordinary UI verification.
   let t=new Date('2026-11-30T16:59:59Z');
   const boundary=createTranslationUsageMeter(runtime,{clock:()=>t});
   assert.equal(await boundary.start(),true);
   const usage={input_tokens:1000,input_tokens_details:{cached_tokens:200},output_tokens:250};
   const receipt=(extra={})=>({status:'completed',model:'gpt-6-luna',service_tier:'default',usage,...extra});
   await boundary.track(async()=>{t=new Date('2026-11-30T17:00:01Z');return receipt()});
   assert.equal((await boundary.status()).monthly.started,'0');
   assert.equal((await boundary.status()).days[0].day,'2026-11-30');
   await boundary.track(async()=>receipt());
   const boundaryReport=await boundary.status();
   assert.equal(boundaryReport.today,'2026-12-01');assert.equal(boundaryReport.daily.started,'1');
   assert.equal(boundaryReport.monthly.estimated_nano_usd,'207000');
   assert.equal(boundaryReport.days.length,2);
   pass('UTC+7 request-start attribution across midnight and month boundary');
   await pool.query('DELETE FROM dice_translation_usage_daily'); // disposable fixture only
   seed=createDice({database:db,mode:'pilot'});await seed.provisionBatch(people.map(([id,name])=>({id,name,password})));await seed.start();await seed.close();seed=null;
   const sq=new DatabaseSync(db);try{sq.prepare("INSERT INTO dice_meta VALUES('identity_only','1')").run()}finally{sq.close()}
   for(const [id,name,role] of people){await pool.query('INSERT INTO public.users(id,name) VALUES($1,$2)',[id,name]);await pool.query('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[id,role])}
   await pool.query("INSERT INTO rooms(id,name) VALUES('general','General'); INSERT INTO members VALUES('general','cost-staff'),('general','cost-other')");
   let meter=createTranslationUsageMeter(runtime,{clock});
   assert.equal(await meter.start(),true);assert.equal((await meter.status()).daily.started,'0');
   let providerCalls=0,behavior='valid';
   const provider=makeOpenAITranslationProvider({usageMeter:meter,client:{responses:{create:async req=>{
    providerCalls++;const units=JSON.parse(req.input).units;
    await new Promise(resolve=>setTimeout(resolve,60));
    if(behavior==='network')throw Error('Synthetic transport error');
    if(behavior==='invalid')return receipt({output_text:'invalid-json'});
    if(behavior==='unknown-tier')return receipt({service_tier:'priority',output_text:JSON.stringify({units:units.map(u=>({index:u.index,source:'ko',text:'Vui lòng xem bản vẽ.'}))})});
    return receipt({output_text:JSON.stringify({units:units.map(u=>({index:u.index,source:'ko',text:'Vui lòng xem bản vẽ.'}))})})
   }}}});
   const core=createPostgresMessages(runtime,{translationProvider:provider,translationCache:true,translationUsage:meter});
   const epoch=(await core.rooms('cost-staff')).find(x=>x.id==='general').membership_epoch;
   const msg=(await core.send('general','cost-staff',{client_id:randomUUID(),membership_epoch:epoch,text:'도면을 확인하세요.'})).message;
   const translate=user=>core.translateMessage('general',user,msg.id,{target:'vi'},async()=>{});
   await Promise.all([translate('cost-staff'),translate('cost-other'),translate('cost-other')]);
   await translate('cost-staff');
   assert.equal(providerCalls,1);assert.equal((await meter.status()).daily.started,'1');
   await provider('35%','vi');assert.equal(providerCalls,1);
   await core.translateMessage('general','cost-other',msg.id,{target:'vi',cache_only:true},async()=>{});
   assert.equal(providerCalls,1);
   pass('one billable provider receipt for concurrent message translations; DICE cache restore and neutral text excluded');
   // Validation failure after a provider response may still be billable.
   behavior='invalid';await assert.rejects(provider('도면을 확인하세요.','vi'));
   behavior='network';await assert.rejects(provider('도면을 확인하세요.','vi'));
   behavior='unknown-tier';await provider('도면을 확인하세요.','vi');
   behavior='valid';
   const m=await meter.status(),daily=m.daily;
   assert.equal(providerCalls,4);
   assert.equal(daily.started,'4');assert.equal(daily.reported,'3');assert.equal(daily.priced,'2');
   assert.equal(daily.unpriced_calls,'2');assert.equal(daily.input_tokens,'3000');assert.equal(daily.cached_input_tokens,'600');assert.equal(daily.output_tokens,'750');assert.equal(daily.api_failures,'1');
   assert.equal(daily.estimated_nano_usd,'414000');assert.equal(m.monthly.estimated_nano_usd,'414000');
   pass('known usage charged even when translation validation rejects; network error and unsupported tier visibly unpriced');
   const restarted=createTranslationUsageMeter(runtime,{clock});
   assert.equal(await restarted.start(),true);assert.equal((await restarted.status()).daily.estimated_nano_usd,'414000');
   const readOnly=createTranslationUsageMeter(runtime,{clock});assert.equal((await readOnly.status()).tracking_active,false);assert.equal((await readOnly.status()).daily.estimated_nano_usd,'414000');
   assert.equal((await restarted.status()).monthly.started,'4');pass('restart preserves cost, and history remains readable if provider is disabled');
   svc=createDice({database:db,mode:'pilot',uiVersion:'v024',postgresCore:core,postgresPasswordIdentity:true,postgresWebFixture:true,postgresDomainAdmin:true});
   const base=await svc.start();
   const call=async(path,token,status=200,body)=>{
    const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
    const data=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,350));return data
   };
   const login=async user=>(await call('/api/auth/login',null,200,{user,password})).token;
   const U=await login('cost-staff'),A=await login('cost-admin'),I=await login('cost-it');
   await call('/api/admin/system',null,401);
   await call('/api/admin/system',U,403);
   const admin=(await call('/api/admin/system',A)).translation;
   assert.equal(admin.provider,'openai');assert.equal(admin.cost_usage.monthly.estimated_nano_usd,'414000');
   assert.equal((await call('/api/admin/system',I)).translation.cost_usage.daily.started,'4');
   assert.ok(!Object.hasOwn(await call('/api/translation/status',U),'cost_usage'));
   assert.ok(!JSON.stringify(admin.cost_usage).includes('cost-staff'));
   pass('actual HTTP authorization: admin/IT allowed, member and anonymous denied, no cost on staff status route');
   browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
   for(const [locale,label] of [['ko-KR','번역 API 사용량 및 비용'],['en-US','Translation API usage and cost'],['vi-VN','Mức sử dụng và chi phí API dịch thuật']]){
    const p=await browser.newPage({locale,viewport:{width:1440,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(16000);
    await p.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    await p.goto(base+'/admin?page=system');
    await p.locator('#username').fill('cost-admin');await p.locator('#password').fill(password);await p.locator('#pilot button[type=submit]').click();
    const section=p.locator('#translation-cost-usage');await section.getByRole('heading',{name:label,exact:true}).waitFor();
    assert.equal(await section.locator('#translation-cost-today strong').textContent(),'$0.000414');
    assert.equal(await section.locator('#translation-cost-month strong').textContent(),'$0.000414');
    assert.equal(await section.locator('#translation-cost-unpriced strong').textContent(),'2');
    assert.equal(await section.locator('#translation-cost-calls strong').textContent(),'4 / 4');
    assert.equal(await section.locator('#translation-cost-daily tbody tr').count(),1);
    assert.ok((await p.locator('#translation-overview').textContent()).includes('gpt-6-luna'));
    assert.ok(!(await p.locator('#translation-overview').textContent()).includes('Local model'));
    if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await p.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'cost-admin-'+locale+'.png')})}
    await p.setViewportSize({width:1000,height:700});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);await p.close();pass(locale+' actual admin browser displays price, calls, model and table without overflow')
   }
   console.log(JSON.stringify({status:'pass',checks,usage:daily,scope:'synthetic provider, isolated PostgreSQL 17 and real browser; no charge or live data'}));
  }finally{if(browser){await browser.close();browser=null}if(svc){await svc.close();svc=null}if(seed){await seed.close();seed=null}}
 });
}finally{if(browser)await browser.close();if(svc)await svc.close();if(seed)await seed.close();await rm(dir,{recursive:true,force:true})}
