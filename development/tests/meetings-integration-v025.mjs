// Real isolated PostgreSQL + native ARM LiveKit + independent browser contexts.
// No production data, network exposure, or permanent services.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,writeFile,rm,open,stat,mkdir,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';
import {createServer} from 'node:net';import dgram from 'node:dgram';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {createPostgresMeetings} from '../services/postgres-meetings.mjs';
import {createRecordingReader} from '../services/recording-reader.mjs';
import {createLiveKitMedia,mediaRoom} from '../services/meeting-media.mjs';
import {Pool} from 'pg';import {chromium} from 'playwright';
const exec=promisify(execFile),docker=(args,opts={})=>exec('docker',args,{timeout:30000,...opts});
const bin=resolve(process.env.DICE_LIVEKIT_BIN||'');
if(!process.env.DICE_LIVEKIT_BIN||!(await stat(bin)).isFile())throw Error('Verified private LiveKit binary required');
const out=resolve(process.argv[2]||'.data/meeting-integration-report.json'),tmp=await mkdtemp(join(await realpath(tmpdir()),'dice-meetings-qa-'));
const name='dice-meeting-qa-'+randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex');
const key='qa-'+randomBytes(10).toString('hex'),secret=randomBytes(32).toString('hex'),pw=randomBytes(20).toString('hex');
let started=false,pool,svc,browser,lk,lkLog;const results=[];
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function pass(n,d={}){const r={test:n,status:'pass',...d};results.push(r);console.log(JSON.stringify(r))}
async function freeTCP(){return new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})})}
async function freeUDP(){return new Promise((resolve,reject)=>{const s=dgram.createSocket('udp4');s.once('error',reject);s.bind(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})})}
async function until(fn,ms=20000){const stop=Date.now()+ms;let last;while(Date.now()<stop){try{const r=await fn();if(r)return r}catch(e){last=e}await delay(250)}throw Error('Condition not reached'+(last?' ('+last.message.slice(0,150)+')':''))}
async function req(base,path,t,data,status=200){
 const response=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{...(t?{Authorization:'Bearer '+t}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(15000)});
 const val=await response.json();assert.equal(response.status,status,path+' expected '+status+' got '+response.status+' '+(val.error||''));return val
}
try{
 const port=await freeTCP(),tcp=await freeTCP(),udp=await freeUDP();
 const config=join(tmp,'livekit.yaml');
 await writeFile(config,'port: '+port+'\nbind_addresses: [127.0.0.1]\nrtc:\n  tcp_port: '+tcp+'\n  udp_port: '+udp+'\n  use_external_ip: false\n  enable_loopback_candidate: true\n  interfaces:\n    includes: [lo0]\n  ips:\n    includes: [127.0.0.1/32]\nroom:\n  auto_create: false\n  max_participants: 30\n  empty_timeout: 120\nkeys:\n  '+key+': '+secret+'\nlogging:\n  level: warn\n',{mode:0o600});
 lkLog=await open(join(tmp,'livekit.log'),'w',0o600);
 lk=spawn(bin,['--config',config,'--bind','127.0.0.1','--node-ip','127.0.0.1'],{stdio:['ignore',lkLog.fd,lkLog.fd]});
 const media=createLiveKitMedia({serverUrl:'http://127.0.0.1:'+port,browserUrl:'ws://127.0.0.1:'+port,apiKey:key,apiSecret:secret});
 try{await until(async()=>{if(lk.exitCode!==null)throw Error('LiveKit exited');return await media.ready()},18000)}catch(e){const log=await readFile(join(tmp,'livekit.log'),'utf8');throw Error('LiveKit startup failed: '+log.replaceAll(secret,'[redacted]').replaceAll(key,'[redacted]').slice(-600))}
 pass('native_livekit_started_loopback',{version:'1.13.11',signal:'127.0.0.1',auto_create:false});
 await docker(['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password}});started=true;
 const addr=(await docker(['port',name,'5432/tcp'])).stdout.trim();assert.match(addr,/^127\.0\.0\.1:\d+$/);
 pool=new Pool({host:'127.0.0.1',port:Number(addr.split(':')[1]),user:'postgres',password,database:'postgres',max:10,connectionTimeoutMillis:2000});pool.on('error',()=>{});
 await until(async()=>{await pool.query('SELECT 1');return true});
 for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql','meetings-schema-v1.sql','admin-policy-schema-v19.sql','admin-organization-schema-v20.sql','admin-invitation-schema-v21.sql','admin-governance-schema-v22.sql'])await pool.query(await readFile(new URL('../infra/postgres/'+f,import.meta.url),'utf8'));
 await pool.query("INSERT INTO users VALUES('minh','Minh'),('jiwon','Jiwon'),('qa-third','Third QA'),('qa-other','Outside QA')");
 const core=createPostgresMessages(pool);
 let fixtureArchive=null,recordingReader=null;
 if(process.env.DICE_RECORDING_FIXTURE_REPORT){
  fixtureArchive=JSON.parse(await readFile(process.env.DICE_RECORDING_FIXTURE_REPORT,'utf8'));assert.equal(fixtureArchive.status,'pass');
  const mount=process.env.DICE_RECORDING_FIXTURE_MOUNT;assert.ok(mount&&resolve(mount)===mount);
  assert.match(fixtureArchive.nas,/\/dice-meeting-archive-qa-[a-zA-Z0-9]+$/);
  recordingReader=await createRecordingReader({nasRoot:fixtureArchive.nas,mountRoot:mount});
 }
 const meetings=createPostgresMeetings(pool,{media,recordingReader,createGroupInTransaction:core.createMeetingGroupInTransaction});
 svc=createDice({database:join(tmp,'auth.sqlite'),postgresCore:core,postgresWebFixture:true,meetingService:meetings,mobilePreview:process.env.DICE_ANDROID_MEETING_ONLY==='1',uiVersion:'v024'});
 await svc.provision({id:'qa-third',name:'Third QA',password:pw});await svc.provision({id:'qa-other',name:'Outside QA',password:pw});
 const base=await svc.start();const call=(path,t,data,status)=>req(base,path,t,data,status);
 const login=async u=>(await call('/api/dev/login',null,{user:u})).token;
 const A=await login('minh'),B=await login('jiwon'),C=(await call('/api/auth/login',null,{user:'qa-third',password:pw})).token,D=(await call('/api/auth/login',null,{user:'qa-other',password:pw})).token;
 const direct=(await call('/api/rooms',A,{kind:'direct',members:['jiwon']},201)).room;
 const group=(await call('/api/rooms',A,{kind:'group',name:'Synthetic meeting QA',members:['jiwon','qa-third']},201)).room;
 await call('/api/meetings',null,undefined,401);
 assert.equal((await call('/api/info')).meetings,true);
 const draft=(r,kind='meeting',extra={})=>({room_id:r.id,kind,mode:'video',title:'Synthetic '+kind,operation_id:randomUUID(),...extra});
 let payload=draft(direct,'call'),a=(await call('/api/meetings',A,payload,201)).meeting,path='/api/meetings/'+a.id;
 assert.equal(a.state,'ringing');assert.equal((await call('/api/meetings',A,payload)).meeting.id,a.id);await call('/api/meetings',A,{...payload,title:'Different'},409);
 await call(path,D,undefined,403);await call(path+'/token',A,{},403);await call(path+'/token',B,{},403);
 await call(path,B,{action:'accept'});await call(path,B,{action:'accept'});const grant=await call(path+'/token',A,{});
 assert.equal(grant.generation,1);assert.ok(grant.token);await call(path,B,{action:'end'});await call(path+'/token',A,{},403);
 assert.equal((await call(path,A)).meeting.state,'ended');assert.equal((await media.participants(mediaRoom(a.id,1))).length,0);
 pass('direct_call_admission_idempotency_end',{anonymous_denied:true,outsider_denied:true,token_before_accept_denied:true,closed_media_room:true});
 const b=(await call('/api/meetings',A,draft(direct,'call'),201)).meeting;
 await pool.query("UPDATE dice_meetings SET ring_expires_at=now()-interval '1 second' WHERE id=$1",[b.id]);
 assert.equal((await call('/api/meetings/'+b.id,B)).meeting.state,'missed');
 const declined=(await call('/api/meetings',A,draft(direct,'call'),201)).meeting;await call('/api/meetings/'+declined.id,B,{action:'decline'});
 const cancelled=(await call('/api/meetings',A,draft(direct,'call'),201)).meeting;await call('/api/meetings/'+cancelled.id,A,{action:'cancel'});
 pass('missed_declined_cancelled_states');
 const g=(await call('/api/meetings',A,draft(group,'meeting',{lobby:true}),201)).meeting;path='/api/meetings/'+g.id;
 await call(path,B,{action:'join'});await call(path+'/token',B,{},403);await call(path,B,{action:'approve',user_id:'jiwon'},403);
 await call(path,A,{action:'approve',user_id:'jiwon'});let old=await call(path+'/token',B,{});
 await call(path,C,{action:'join'});await call(path,A,{action:'deny',user_id:'qa-third'});await call(path+'/token',C,{},403);
 await call(path,B,{action:'end'},403);await call(path,B,{action:'policy',sharing:'hosts'},403);
 await call(path,A,{action:'policy',sharing:'hosts'});const current=await call(path+'/token',B,{});
 assert.ok(current.generation>old.generation);
 const decoded=JSON.parse(Buffer.from(current.token.split('.')[1],'base64url').toString());assert.ok(!decoded.video.canPublishSources.includes('screen_share'));
 await call(path,A,{action:'remove',user_id:'jiwon'});await call(path+'/token',B,{},403);await pool.query('UPDATE dice_governance SET meeting_recording=false WHERE singleton');await call(path,A,{action:'record_request',kind:'video'},403);await pool.query('UPDATE dice_governance SET meeting_recording=true WHERE singleton');await call(path,A,{action:'record_request',kind:'video'},503);
 await call(path,A,{action:'end'});
 pass('group_lobby_policy_removal_recording_disabled',{lobby_verified:true,room_rotated:true,share_scope_verified:true,removed_denied:true,egress_disabled_fail_closed:true});
 const sch=(await call('/api/meetings',A,draft(group,'meeting',{starts_at:new Date(Date.now()+3600000).toISOString()}),201)).meeting;path='/api/meetings/'+sch.id;
 await call(path,B,{action:'join'},409);
 const editPayload={action:'reschedule',version:sch.version,title:'Edited synthetic meeting',starts_at:new Date(Date.now()+7200000).toISOString(),lobby:false};
 await call(path,B,editPayload,403);const edited=(await call(path,A,editPayload)).meeting;assert.equal(edited.title,editPayload.title);assert.equal(edited.version,sch.version+1);await call(path,A,editPayload,409);await call(path,A,{...editPayload,version:edited.version,starts_at:'bad'},400);
 pass('scheduled_edit_authorization_conflict',{host_only:true,version_conflict:true,invalid_date_denied:true});
 await call(path,A,{action:'start'});await call(path,B,{action:'join'});await call(path,A,{action:'end'});pass('scheduled_host_start');
 const subset=(await call('/api/meetings',A,draft(group,'meeting',{invitees:['jiwon']}),201)).meeting,sp='/api/meetings/'+subset.id;
 assert.equal(subset.members.length,2);assert.ok(subset.invite_candidates.some(x=>x.user_id==='qa-third'));await call(sp,C,undefined,403);
 await call(sp,B,{action:'invite',user_id:'qa-third'},403);await call(sp,A,{action:'invite',user_id:'qa-other'},403);
 const invited=(await call(sp,A,{action:'invite',user_id:'qa-third'})).meeting;assert.equal(invited.members.length,3);await call(sp,A,{action:'invite',user_id:'qa-third'});
 await call(sp,C,{action:'join'});assert.equal((await call(sp,C)).meeting.my_state,'admitted');await call(sp,A,{action:'end'});
 pass('selected_room_invites_and_negative_authorization',{subset:true,nonmember_denied:true,nonhost_denied:true,idempotent:true});
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=document-user-activation-required']});
 if(process.env.DICE_ANDROID_MEETING_ONLY==='1'){const {checkMobileMeetings}=await import('./android-mobile-meetings-check.mjs');await checkMobileMeetings({browser,base,group,pass});if(process.env.DICE_ANDROID_MEDIA_ROUND3==='1'){const {checkMobileMedia}=await import('./android-mobile-media-round3.mjs');await checkMobileMedia({browser,base,direct,pass,call,A,B,media,mediaRoom,until,out});}await writeFile(out,JSON.stringify({status:'pass',results,limits:['isolated PG','mobile phone viewport','real meeting API',process.env.DICE_ANDROID_MEDIA_ROUND3==='1'?'synthetic browser media; native Android camera and screen capture not validated':'media not tested in phone viewport']},null,2)+'\n',{mode:0o600});}else{
 const ca=await browser.newContext({locale:'en-US',viewport:{width:1360,height:880},permissions:['camera','microphone']}),cb=await browser.newContext({locale:'en-US',viewport:{width:1180,height:800},permissions:['camera','microphone']});
 // Observe real Web Audio buffers in Chromium. No autoplay override or microphone
 // needed for ring output. An analyser attached to each production gain measures
 // the actual rendered audio signal without adding a second audible output.
 for(const context of [ca,cb])await context.addInitScript(()=>{
  window.qaTones=[];
  const original=AudioBufferSourceNode.prototype.start,connect=AudioNode.prototype.connect;
  AudioBufferSourceNode.prototype.start=function(...args){
   const b=this.buffer;
   if(this.loop&&b?.sampleRate===24000&&[76800,96000,120000].includes(b.length)){
    const c=this.context,a=c.createAnalyser(),silent=c.createGain();silent.gain.value=0;
    connect.call(this,a);a.connect(silent);silent.connect(c.destination);
    const entry={duration:b.duration,started:c.currentTime,ended:false,analyser:a,context:c};
    window.qaTones.push(entry);this.addEventListener('ended',()=>{entry.ended=true;a.disconnect();silent.disconnect()},{once:true});
   }
   return original.apply(this,args)
  }
 });
 const pa=await ca.newPage(),pb=await cb.newPage();const pageErrors=[];for(const p of [pa,pb])p.on('pageerror',e=>pageErrors.push(e.message.slice(0,200)));
 await Promise.all([pa.goto(base),pb.goto(base)]);await Promise.all([pa.locator('[data-user=minh]').click(),pb.locator('[data-user=jiwon]').click()]);
 await Promise.all([pa.locator('#app').waitFor(),pb.locator('#app').waitFor(),pa.locator('#mtg-call-menu-toggle').waitFor(),pb.locator('#mtg-call-menu-toggle').waitFor()]);
 await Promise.all([pa.evaluate(id=>choose(rooms.find(r=>r.id===id)),direct.id),pb.evaluate(id=>choose(rooms.find(r=>r.id===id)),direct.id)]);
 const second=await cb.newPage();second.on('pageerror',e=>pageErrors.push(e.message.slice(0,200)));await second.goto(base);await second.locator('[data-user=jiwon]').click();await second.locator('#app').waitFor();
 const playing=async(p,duration)=>p.evaluate(d=>window.qaTones.filter(x=>!x.ended&&x.context.state==='running'&&(!d||Math.abs(x.duration-d)<.001)).length,duration);
 async function hasAudibleSignal(p,duration){
  return p.evaluate(d=>window.qaTones.some(x=>{if(x.ended||Math.abs(x.duration-d)>.001||x.context.state!=='running')return false;const a=new Float32Array(x.analyser.fftSize);x.analyser.getFloatTimeDomainData(a);return Math.sqrt(a.reduce((sum,v)=>sum+v*v,0)/a.length)>.025}),duration)
 }
 await pa.locator('#mtg-call-menu-toggle').click();await pa.locator('#mtg-video-call').waitFor();assert.equal(await pa.locator('#mtg-call-menu-toggle').getAttribute('aria-expanded'),'true');await pa.locator('#mtg-video-call').click();await pb.locator('#mtg-accept-incoming').waitFor({timeout:15000});assert.equal(await pb.locator('.mtg-incoming-copy strong').textContent(),'Minh');
 await second.locator('#mtg-accept-incoming').waitFor({timeout:15000});
 await until(async()=>await playing(pa,4)===1&&await playing(pb,3.2)+await playing(second,3.2)===1,15000);
 await until(async()=>await hasAudibleSignal(pa,4),10000);const receiver=(await playing(pb,3.2))?pb:second;
 await until(()=>hasAudibleSignal(receiver,3.2),10000);
 assert.equal(await playing(pb,3.2)+await playing(second,3.2),1);
 const held=await pb.evaluate(async()=>(await navigator.locks.query()).held.filter(x=>x.name==='dice.meeting.sound.jiwon').length);assert.equal(held,1);
 pass('ringtone_ringback_actual_browser_audio_and_cross_tab_lock',{caller_pcm_signal:true,receiver_pcm_signal:true,user_gesture_required:true,receiver_tabs:2,one_ringtone:true});
 await pb.screenshot({path:out.replace(/\.json$/,'-incoming.png')});
 // Hold the actual accept response and media token separately. The real
 // PostgreSQL admission must update the UI before the SFU handshake completes.
 let releaseAccept,releaseToken,acceptCalls=0;
 const acceptGate=new Promise(r=>releaseAccept=r),tokenGate=new Promise(r=>releaseToken=r);
 const guardedRoute=async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;
  if(req.method()==='POST'&&p.endsWith('/token')){await tokenGate;return route.continue()}
  if(req.method()==='POST'&&req.postDataJSON()?.action==='accept'){
   acceptCalls++;await acceptGate;return route.continue();
  }
  return route.continue()
 };
 await pb.route('**/api/meetings/**',guardedRoute);
 try{
  await pb.locator('#mtg-accept-incoming').click();
  await pb.locator('#mtg-accept').waitFor();assert.equal(await pb.locator('#mtg-accept').isDisabled(),true);
  await pb.locator('#mtg-accept').evaluate(b=>b.click());assert.equal(acceptCalls,1);
  releaseAccept();
  await pb.locator('#mtg-end').waitFor();assert.equal(await pb.locator('#mtg-end').isEnabled(),true);
  assert.equal(await pb.locator('#mtg-state').textContent(),'active');
  assert.equal(await pb.locator('#mtg-accept').count(),0);
  assert.equal(await pb.locator('#mtg-error').textContent(),'');
  assert.equal(acceptCalls,1);
  pass('accept_admission_before_media_and_duplicate_guard',{duplicate_posts:acceptCalls,active_before_media:true,end_enabled:true});
 }finally{releaseAccept();releaseToken()}
 await until(async()=>await playing(pa)===0&&await playing(pb)===0&&await playing(second)===0,15000);
 pass('ringtone_stops_on_remote_accept',{all_three_pages_silent:true});await second.close();

 await Promise.all([pa.locator('#mtg-media-status').filter({hasText:'Connected'}).waitFor({timeout:30000}),pb.locator('#mtg-media-status').filter({hasText:'Connected'}).waitFor({timeout:30000})]);
 await until(async()=>await pa.locator('#mtg-grid .mtg-tile').count()===2&&await pb.locator('#mtg-grid .mtg-tile').count()===2);
 await pb.unroute('**/api/meetings/**',guardedRoute);
 const currentCall=(await call('/api/meetings',A)).meetings.find(x=>x.room_id===direct.id&&x.state==='active');assert.ok(currentCall);
 const stale=await call('/api/meetings/'+currentCall.id+'/token',A,{});
 for(const page of [pa,pb]){await page.locator('#mtg-mic').click();await page.locator('#mtg-camera').click()}
 await until(async()=>{for(const p of [pa,pb]){if(!await p.evaluate(()=>[...document.querySelectorAll('#mtg-grid video')].filter(v=>v.readyState>=2&&v.videoWidth>0).length>=2))return false}return true},25000);
 const participants=await media.participants(mediaRoom(currentCall.id,currentCall.generation));assert.equal(participants.length,2);assert.ok(participants.every(x=>x.tracks.length>=2));
 await until(async()=>((await call('/api/meetings/'+currentCall.id,A)).meeting.attendance||[]).filter(x=>x.connected).length===2,15000);
 pass('two_browser_real_sfu_audio_video',{browser_contexts:2,fake_devices:true,video_tracks_decoded:true,server_tracks:participants.map(x=>x.tracks.length),observed_attendance:2});
 const attendA=(await call('/api/meetings/'+currentCall.id,A)).meeting.attendance,attendB=(await call('/api/meetings/'+currentCall.id,B)).meeting.attendance;
 assert.equal(attendA.length,2);assert.equal(attendB.length,1);assert.equal(attendB[0].user_id,'jiwon');assert.ok(Number.isInteger(attendA[0].observed_seconds));
 pass('attendance_scope_and_observed_duration',{host_sees_both:true,member_self_only:true,observed_seconds:true});
 await pa.locator('#mtg-chat-toggle').click();await pb.locator('#mtg-chat-toggle').click();
 await pa.locator('#mtg-chat-input').fill('Synthetic <script>QA</script>');await pa.locator('#mtg-chat-send').click();
 await pb.locator('#mtg-chat-log').getByText('Synthetic <script>QA</script>',{exact:true}).waitFor({timeout:15000});assert.equal(await pb.locator('#mtg-chat-log script').count(),0);
 await pb.locator('#mtg-chat-input').fill('QA reply');await pb.locator('#mtg-chat-send').click();await pa.locator('#mtg-chat-log').getByText('QA reply',{exact:true}).waitFor({timeout:15000});
 await new Promise(r=>setTimeout(r,600));await pb.locator('#mtg-chat-reactions button').first().click();await pa.locator('#mtg-reaction-bubble').waitFor({timeout:10000});
 await pa.locator('#mtg-side-close button').click();await pb.locator('#mtg-side-close button').click();
 pass('ephemeral_meeting_data_chat_reactions',{actual_sfu_data:true,both_directions:true,escaped_text:true,reaction:true});
 const beforeOrder=await pa.locator('#mtg-grid .mtg-tile').evaluateAll(x=>x.map(t=>t.dataset.identity));
 await pa.locator('#mtg-grid .mtg-tile-grip').first().focus();await pa.keyboard.press('ArrowRight');assert.deepEqual(await pa.locator('#mtg-grid .mtg-tile').evaluateAll(x=>x.map(t=>t.dataset.identity)),beforeOrder.slice().reverse());
 pass('participant_reorder_keyboard',{actual_tiles:true,order_changed:true});
 assert.ok(await pa.locator('#mtg-center').isHidden());assert.ok(await pa.locator('#mtg-side').isHidden());
 const frame=await pa.locator('#mtg-stage').boundingBox(),toolbar=await pa.locator('#mtg-toolbar').boundingBox();assert.ok(frame.height>400&&toolbar.y>=frame.y+frame.height-4,'dedicated video stage and bottom toolbar');
 await pa.locator('#mtg-layout').click();await pa.locator('[data-layout-value=side]').click();assert.equal(await pa.locator('#mtg-grid').getAttribute('data-layout'),'side');
 await pa.locator('#mtg-layout').click();await pa.locator('[data-layout-value=thumbnail]').click();assert.equal(await pa.locator('#mtg-grid').getAttribute('data-layout'),'thumbnail');
 await pa.locator('#mtg-layout').click();await pa.locator('[data-layout-value=speaker]').click();assert.equal(await pa.locator('#mtg-grid').getAttribute('data-layout'),'speaker');
 await pa.locator('#mtg-layout').click();await pa.locator('[data-layout-value=gallery]').click();assert.equal(await pa.locator('#mtg-grid').getAttribute('data-layout'),'gallery');
 await pa.locator('#mtg-participants-toggle').click();assert.ok(await pa.locator('#mtg-side').isVisible());assert.equal(await pa.locator('#mtg-participants .mtg-member').count(),2);await pa.locator('#mtg-side-close button').click();assert.ok(await pa.locator('#mtg-side').isHidden());
 await pa.screenshot({path:out.replace(/\.json$/,'-call.png')});pass('lark_informed_meeting_surface',{separate_home:true,large_stage:true,bottom_toolbar:true,four_layouts:true,participants_side_panel:true});
 await pa.locator('#mtg-minimize').click();assert.ok(await pa.locator('#mtg-panel').evaluate(x=>x.classList.contains('minimized')));await pa.locator('#mtg-room-card').waitFor();const chatBoxes=await pa.evaluate(()=>['mtg-room-card','timeline','text'].map(id=>{const b=document.getElementById(id).getBoundingClientRect();return {top:b.top,bottom:b.bottom,height:b.height}}));assert.ok(chatBoxes[0].bottom<=chatBoxes[1].top+1&&chatBoxes[1].height>200&&chatBoxes[1].bottom<=chatBoxes[2].top+3,'meeting banner must preserve chat layout');await pa.locator('#mtg-minimize').click();
 await pa.locator('#mtg-layout').click();await pa.locator('#mtg-hide-own').check();assert.equal(await pa.locator('#mtg-grid .mtg-tile').count(),1);await pa.locator('#mtg-hide-own').uncheck();assert.equal(await pa.locator('#mtg-grid .mtg-tile').count(),2);await pa.keyboard.press('Escape');
 await pa.locator('#mtg-grid .mtg-tile').nth(1).dblclick();assert.equal(await pa.locator('#mtg-grid .mtg-tile.pinned').count(),1);await pa.locator('#mtg-grid .mtg-tile.pinned').dblclick();assert.equal(await pa.locator('#mtg-grid .mtg-tile.pinned').count(),0);
 for(const lang of ['ko','vi','en']){await pa.evaluate(l=>setUiPreference('language',l),lang);assert.equal(await pa.locator('#mtg-camera').getAttribute('aria-label'),({ko:'카메라',vi:'Camera',en:'Camera'})[lang]);assert.equal(await pa.locator('#mtg-mic').getAttribute('aria-label'),({ko:'마이크',vi:'Micrô',en:'Microphone'})[lang]);assert.ok(await pa.locator('#mtg-end').isVisible())}
 await pa.setViewportSize({width:940,height:650});await pa.evaluate(()=>setUiPreference('theme','dark'));await pa.screenshot({path:out.replace(/\.json$/,'-dark.png')});const narrow=await pa.locator('#mtg-end').boundingBox();assert.ok(narrow.x>=0&&narrow.x+narrow.width<=940&&narrow.y+narrow.height<=650);await pa.evaluate(()=>setUiPreference('theme','light'));await pa.setViewportSize({width:1360,height:880});pass('meeting_ui_chat_layout_locales_pin_hide_dark',{chat_grid_verified:true,three_locales:true,pin_and_hide:true,dark:true,compact_viewport:true});
 // Direct-to-group conversion retains the same two connected SFU participants.
 const directPath='/api/meetings/'+currentCall.id,expandPayload={action:'expand',user_id:'qa-third',title:'Synthetic expanded call'};
 await call(directPath,B,expandPayload,403);
 const roomsBefore=(await pool.query('SELECT count(*)::int AS n FROM rooms')).rows[0].n;
 await call(directPath,A,{...expandPayload,user_id:'unknown-fixture-user'},400);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM rooms')).rows[0].n,roomsBefore);
 await pa.locator('#mtg-participants-toggle').click();await pa.locator('#mtg-expand').click();await pa.locator('#mtg-expand-dialog').waitFor();
 await pa.locator('#mtg-expand-user').selectOption('qa-third');await pa.locator('#mtg-expand-title').fill(expandPayload.title);await pa.locator('#mtg-expand-submit').click();
 const expanded=await until(async()=>{const x=(await call(directPath,A)).meeting;return x.kind==='meeting'?x:null});
 assert.notEqual(expanded.room_id,direct.id);assert.equal(expanded.generation,currentCall.generation);assert.equal(expanded.host_id,'minh');assert.equal(expanded.members.length,3);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM messages WHERE room_id=$1',[expanded.room_id])).rows[0].n,0);
 assert.equal((await media.participants(mediaRoom(currentCall.id,currentCall.generation))).length,2);await call(directPath,D,undefined,403);
 assert.equal((await call(directPath,C)).meeting.my_state,'invited');await call(directPath+'/token',C,{},403);
 await call(directPath,A,expandPayload,409);await pa.locator('#mtg-expand-dialog').waitFor({state:'hidden'});assert.equal(await pa.locator('#mtg-media-status').textContent(),'Connected');assert.equal(await pb.locator('#mtg-media-status').textContent(),'Connected');
 const thirdCtx=await browser.newContext({locale:'en-US',permissions:['camera','microphone']}),third=await thirdCtx.newPage();third.on('pageerror',e=>pageErrors.push(e.message.slice(0,200)));
 await third.goto(base+'/?meeting='+expanded.id);await third.locator('#login-user').fill('qa-third');await third.locator('#login-password').fill(pw);await third.locator('#pilot-login button[type=submit]').click();
 await third.locator('#mtg-join').waitFor({timeout:15000});await third.locator('#mtg-join').click();await third.locator('#mtg-preview-join').click();
 await third.locator('#mtg-media-status').filter({hasText:'Connected'}).waitFor({timeout:30000});
 await until(async()=> (await media.participants(mediaRoom(currentCall.id,currentCall.generation))).length===3,20000);
 assert.equal((await call(directPath,A)).meeting.generation,currentCall.generation);
 pass('direct_to_group_atomic_expansion',{same_meeting_id:true,same_generation:true,media_participants_preserved:2,new_third_live_join:true,new_group_no_private_history:true,negative_cases:true});
 await third.locator('#mtg-leave').click();await until(async()=> (await media.participants(mediaRoom(currentCall.id,currentCall.generation))).length===2);await thirdCtx.close();

 if(await pa.locator('#mtg-side').isVisible())await pa.locator('#mtg-side-close button').click();
 await pa.locator('#mtg-end').click();await until(async()=>((await call('/api/meetings/'+currentCall.id,B)).meeting.state==='ended'));await until(async()=>await pb.locator('#mtg-stage').isHidden());
 // Try an already-issued token against the deleted old room using a clean browser context.
 const staleResult=await pb.evaluate(async g=>{
  const r=new LivekitClient.Room();let connected=false;
  try{await Promise.race([r.connect(g.url,g.token,{maxRetries:0}),new Promise((_,rej)=>setTimeout(()=>rej(Error('deadline')),6500))]);connected=true}catch{}finally{await r.disconnect().catch(()=>{})}return connected
 },stale);
 assert.equal(staleResult,false);pass('old_room_token_cannot_rejoin_after_end',{auto_create_disabled:true,old_room_rejoin_rejected:true});
 // Four independent DICE browser contexts. Synthetic screen picker publishes a real SFU screen track without capturing a real desktop.
 const group4=(await call('/api/rooms',A,{kind:'group',name:'Synthetic four participant QA',members:['jiwon','qa-third','qa-other']},201)).room;
 const cc=await browser.newContext({locale:'en-US',viewport:{width:1000,height:780},permissions:['camera','microphone']});
 const cd=await browser.newContext({locale:'en-US',viewport:{width:1280,height:800},permissions:['camera','microphone']});
 const pc=await cc.newPage(),pd=await cd.newPage();
 for(const p of [pc,pd])p.on('pageerror',e=>pageErrors.push(e.message.slice(0,200)));
 for(const [p,user] of [[pc,'qa-third'],[pd,'qa-other']]){
  await p.goto(base);await p.locator('#login-user').fill(user);await p.locator('#login-password').fill(pw);await p.locator('#pilot-login button[type=submit]').click();await p.locator('#app').waitFor()
 }
 for(const p of [pa,pb,pc,pd])await p.evaluate(async id=>{await refreshRooms();choose(rooms.find(r=>r.id===id))},group4.id);
 await pa.setViewportSize({width:1788,height:653});const {checkStandaloneSettings}=await import('./worker1-common-ui-browser.mjs');await checkStandaloneSettings(pa,{meetings:true});pass('worker1_common_meeting_settings_bridge',{nativeSettings:true,reminderControl:true,optionalProvidersAbsent:true});await pa.locator('#mtg-open').click();assert.ok(await pa.locator('#mtg-center').isVisible());assert.equal(await pa.locator('#mtg-open').getAttribute('aria-current'),'page');
 const tile=await pa.locator('#mtg-join-new').boundingBox();assert.ok(Math.abs(tile.width-147)<1&&Math.abs(tile.height-114)<1,JSON.stringify(tile));
 await pa.screenshot({path:out.replace(/\.json$/,'-home.png')});
 await pa.locator('#mtg-history-open').click();await pa.locator('#mtg-history-dialog').waitFor();const history=pa.locator('#mtg-history-results [data-history-id]');assert.ok(await history.count()>0);
 const first=history.first(),firstTitle=await first.locator('strong').textContent(),firstHost=await first.getAttribute('data-organizer-id');
 await pa.locator('#mtg-history-query').fill('unlikely-no-such-meeting-qa');assert.equal(await history.count(),0);
 await pa.locator('#mtg-history-query').fill(firstTitle);assert.ok(await history.count()>0);await pa.locator('#mtg-history-organizer').selectOption(firstHost);assert.ok(await history.count()>0);
 for(const host of await history.evaluateAll(rows=>rows.map(r=>r.dataset.organizerId)))assert.equal(host,firstHost);
 await pa.screenshot({path:out.replace(/\.json$/,'-history.png')});await pa.keyboard.press('Escape');assert.ok(await pa.locator('#mtg-history-dialog').isHidden());
 await pa.locator('#mtg-settings-open').click();await pa.locator('#mtg-home-settings').waitFor();await pa.locator('#mtg-home-devices select').first().waitFor();assert.equal(await pa.locator('#mtg-home-devices select:visible').count(),2);await pa.locator('#mtg-settings-nav [data-tab=video]').click();await until(async()=>await pa.locator('#mtg-home-devices select:visible').count()===1);await pa.locator('#mtg-settings-nav [data-tab=audio]').click();await until(async()=>await pa.locator('#mtg-home-devices select:visible').count()===2);await pa.keyboard.press('Escape');assert.ok(await pa.locator('#mtg-home-settings').isHidden());
 pass('original_home_geometry_and_history_search',{originalDesktopTile:[147,114],candidateTile:[tile.width,tile.height],titleFilter:true,organizerFilter:true,settingsDeviceFields:3,historyScope:'authorized recent list only'});
 await pa.locator('#nav-messages').click();assert.ok(await pa.locator('#mtg-center').isHidden());await pa.setViewportSize({width:1360,height:880});
 await pa.evaluate(()=>{window.qaPreviewTracks=[];const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async c=>{const s=await original(c);window.qaPreviewTracks.push(...s.getTracks());return s}});
 await pa.locator('#mtg-call-menu-toggle').click();await pa.locator('#mtg-preview-dialog').waitFor();
 assert.equal((await call('/api/meetings',A)).meetings.filter(m=>m.room_id===group4.id&&m.state==='active').length,0);
 await pa.locator('#mtg-preview-camera').click();await until(()=>pa.evaluate(()=>document.querySelector('#mtg-preview-video').videoWidth>0));
 await pa.locator('#mtg-preview-mic').click();await until(()=>pa.evaluate(()=>window.qaPreviewTracks.length===2));
 await pa.screenshot({path:out.replace(/\.json$/,'-preview.png')});
 await pa.keyboard.press('Escape');await pa.locator('#mtg-preview-dialog').waitFor({state:'hidden'});await until(()=>pa.evaluate(()=>window.qaPreviewTracks.every(t=>t.readyState==='ended')));
 assert.equal((await call('/api/meetings',A)).meetings.filter(m=>m.room_id===group4.id&&m.state==='active').length,0);
 await pa.locator('#mtg-call-menu-toggle').click();await pa.locator('#mtg-preview-join').click();
 pass('local_prejoin_preview_and_cancel',{camera_decoded:true,mic_track:true,all_tracks_released:true,no_meeting_created_before_confirm:true});
 const g4=await until(async()=>((await call('/api/meetings',A)).meetings.find(m=>m.room_id===group4.id&&m.state==='active')));
 const gp='/api/meetings/'+g4.id;
 for(const p of [pb,pc,pd]){
  if(await p.locator('#mtg-center').isHidden())await p.locator('#mtg-open').click();await p.locator('.mtg-list-item[data-meeting-id="'+g4.id+'"]').click();try{await p.locator('#mtg-join').click({timeout:12000});await p.locator('#mtg-preview-join').click()}catch(e){throw Error('Group join UI: '+(await p.locator('#mtg-error').textContent())+' / '+(await p.locator('#mtg-state').textContent()))}
 }
 await Promise.all([pa,pb,pc,pd].map(p=>p.locator('#mtg-media-status').filter({hasText:'Connected'}).waitFor({timeout:30000})));
 for(const p of [pa,pb,pc,pd])await p.locator('#mtg-camera').click();
 await until(async()=>{for(const p of [pa,pb,pc,pd])if(!await p.evaluate(()=>[...document.querySelectorAll('#mtg-grid video')].filter(v=>v.readyState>=2&&v.videoWidth>0).length>=4))return false;return true},30000);
 let gparts=await media.participants(mediaRoom(g4.id,g4.generation));assert.equal(gparts.length,4);assert.ok(gparts.every(x=>x.tracks.some(t=>Number(t.source)===1)));
 pass('four_browser_group_video',{independent_contexts:4,all_four_remote_and_local_video_decoded:true,actual_sfu:true});
 for(const p of [pa,pb,pc,pd])await p.locator('#mtg-mic').click();
 await until(async()=> (await media.participants(mediaRoom(g4.id,g4.generation))).filter(p=>p.tracks.some(t=>Number(t.source)===2&&!t.muted)).length===4,20000);
 await call(gp,B,{action:'mute_all'},403);
 pa.once('dialog',d=>d.accept());await pa.locator('#mtg-participants-toggle').click();await pa.locator('#mtg-mute-all').click();
 await until(async()=>{const pp=await media.participants(mediaRoom(g4.id,g4.generation));return pp.length===4&&pp.every(p=>p.name==='Minh'?p.tracks.some(t=>Number(t.source)===2&&!t.muted):!p.tracks.some(t=>Number(t.source)===2&&!t.muted))},20000);
 await pa.locator('#mtg-side-close button').click();
 await pb.locator('#mtg-mic').click();await until(async()=> (await media.participants(mediaRoom(g4.id,g4.generation))).some(p=>p.name==='Jiwon'&&p.tracks.some(t=>Number(t.source)===2&&!t.muted)),20000);
 pass('mute_all_real_sfu_and_self_unmute',{nonmanager_denied:true,other_three_muted:true,host_preserved:true,self_unmute_allowed:true});

 const interrupt=(await call('/api/meetings',B,draft(direct,'call'),201)).meeting;await pa.locator('#mtg-decline-incoming').waitFor({timeout:15000});assert.ok(await pa.locator('#mtg-accept-incoming').isDisabled());await pa.locator('#mtg-decline-incoming').click();await until(async()=>((await call('/api/meetings/'+interrupt.id,B)).meeting.state==='declined'));
 assert.equal((await media.participants(mediaRoom(g4.id,g4.generation))).length,4);assert.ok(await pa.locator('#mtg-media-status').filter({hasText:'Connected'}).isVisible());
 pass('busy_incoming_decline_preserves_meeting',{declined_without_changing_current_selection:true,all_four_media_preserved:true});
 const oldPeer=(await media.participants(mediaRoom(g4.id,g4.generation))).find(p=>p.name==='Minh');assert.ok(oldPeer);
 await media.disconnectParticipant(mediaRoom(g4.id,g4.generation),oldPeer.identity);
 await until(async()=>{const participants=await media.participants(mediaRoom(g4.id,g4.generation));const p=participants.find(p=>p.identity===oldPeer.identity);return p&&p.sid!==oldPeer.sid&&participants.length===4},45000);
 await pa.locator('#mtg-media-status').filter({hasText:'Connected'}).waitFor({timeout:20000});assert.equal((await call(gp,A)).meeting.generation,g4.generation);
 // Newly connected client must not silently restart its camera or mic.
 const newPeer=(await media.participants(mediaRoom(g4.id,g4.generation))).find(p=>p.identity===oldPeer.identity);
 assert.ok(!newPeer.tracks?.some(t=>[1,2].includes(Number(t.source))&&!t.muted));await pa.locator('#mtg-camera').click();await until(async()=> (await media.participants(mediaRoom(g4.id,g4.generation))).find(p=>p.identity===oldPeer.identity)?.tracks?.some(t=>Number(t.source)===1));
 pass('forced_media_disconnect_reconnect',{same_meeting_and_generation:true,new_participant_sid:true,no_automatic_camera_or_microphone:true});
 await pa.evaluate(()=>{
  navigator.mediaDevices.getDisplayMedia=async()=>{
   const c=document.createElement('canvas');c.width=1280;c.height=720;
   const ctx=c.getContext('2d');let i=0;
   const draw=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#172c4c';ctx.font='44px sans-serif';ctx.fillText('SYNTHETIC DICE SCREEN QA',60,110);ctx.font='24px sans-serif';ctx.fillText('Grid A-204 / 1:100 / '+i++,60,190)};
   draw();const t=setInterval(draw,150),stream=c.captureStream(12);stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(t),{once:true});return stream
  }
 });
 await pa.locator('#mtg-share').click();
 await until(async()=>((await call(gp,A)).meeting.share_owner_id==='minh'&&(await media.participants(mediaRoom(g4.id,g4.generation))).some(p=>p.tracks.some(t=>Number(t.source)===3))),20000);
 await call(gp,B,{action:'share_claim'},409);
 await until(async()=>await pb.evaluate(()=>!!document.querySelector('.mtg-visual.screen video')&&document.querySelector('.mtg-visual.screen video').videoWidth>0),20000);
 assert.equal(await pb.locator('#mtg-grid').getAttribute('data-layout'),'side');assert.equal(await pb.locator('#mtg-grid .mtg-tile').count(),5);
 await pb.locator('#mtg-layout').click();await pb.locator('#mtg-share-width').fill('65');assert.equal(await pb.locator('#mtg-grid').evaluate(e=>e.style.getPropertyValue('--mtg-share-width')),'65%');await pb.keyboard.press('Escape');
 pass('share_ratio_control',{width_percent:65});assert.equal(await pb.locator('#mtg-grid .mtg-tile.shared').count(),1);await pb.screenshot({path:out.replace(/\.json$/,'-group-share.png')});
 await pa.locator('#mtg-share-options').click();await pa.locator('#mtg-pause-share').click();await until(async()=> (await media.participants(mediaRoom(g4.id,g4.generation))).some(p=>p.tracks.some(t=>Number(t.source)===3&&t.muted)),15000);
 await pb.locator('.mtg-share-paused-label').waitFor({timeout:15000});assert.equal((await call(gp,A)).meeting.share_owner_id,'minh');
 await pa.locator('#mtg-share-options').click();await pa.locator('#mtg-pause-share').click();await until(async()=>await pb.evaluate(()=>!!document.querySelector('.mtg-visual.screen video')&&document.querySelector('.mtg-visual.screen video').videoWidth>0),20000);
 pass('screen_pause_resume_preserves_share_lease',{remote_pause_visible:true,resumed:true,exclusive_lease:true});
 await pa.locator('#mtg-share').click();await until(async()=>!(await call(gp,A)).meeting.share_owner_id,15000);
 pass('actual_screen_track_and_exclusive_share_lease',{synthetic_capture:true,screen_track_decoded:true,second_claim_rejected:true});
 await pa.locator('#mtg-share-options').click();await pa.locator('#mtg-whiteboard').click();await pa.locator('#mtg-board-dialog').waitFor({timeout:15000});const canvas=pa.locator('#mtg-board-canvas'),bounds=await canvas.boundingBox();
 await pa.mouse.move(bounds.x+40,bounds.y+40);await pa.mouse.down();await pa.mouse.move(bounds.x+210,bounds.y+160,{steps:12});await pa.mouse.up();
 assert.ok(await canvas.evaluate(c=>{const b=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let i=0;i<b.length;i+=4)if(b[i]<150&&b[i+1]<150&&b[i+2]<200)return true;return false}));
 await until(async()=>await pb.evaluate(()=>!!document.querySelector('.mtg-visual.screen video')&&document.querySelector('.mtg-visual.screen video').videoWidth>0),20000);
 await call(gp,B,{action:'share_claim'},409);
 await pa.screenshot({path:out.replace(/\.json$/,'-whiteboard.png')});
 await pa.locator('#mtg-board-stop').click();await until(async()=>!(await call(gp,A)).meeting.share_owner_id,15000);
 await pa.locator('#mtg-board-dialog').waitFor({state:'hidden'});
 pass('presenter_whiteboard_canvas_sfu',{local_strokes:true,remote_decoded:true,other_claim_denied:true,lease_released:true});
 await pd.locator('#mtg-leave').click();await until(async()=>{const r=await call(gp,A);return r.meeting.members.find(x=>x.user_id==='qa-other').state==='left'&&(await media.participants(mediaRoom(g4.id,g4.generation))).length===3});
 assert.equal((await call(gp,A)).meeting.generation,g4.generation);
 assert.ok(await pa.locator('#mtg-media-status').filter({hasText:'Connected'}).isVisible());
 await pa.locator('#mtg-end').click();await until(async()=>((await call(gp,A)).meeting.state==='ended'));
 pass('group_leave_preserves_other_media',{generation_unchanged:true,three_remaining:true});
 await cc.close();await cd.close();
 const linkContext=await browser.newContext({locale:'en-US'}),linkPage=await linkContext.newPage();linkPage.on('pageerror',e=>pageErrors.push(e.message.slice(0,200)));
 await linkPage.goto(base+'/?meeting='+g4.id);await linkPage.locator('[data-user=minh]').click();await linkPage.locator('#mtg-panel').waitFor({timeout:12000});
 assert.equal(await linkPage.locator('#mtg-state').textContent(),'ended');assert.ok(!new URL(linkPage.url()).searchParams.has('meeting'));await linkContext.close();
 pass('authenticated_deep_link',{resolved_after_login:true,no_automatic_join:true});
 // Bounded 8/12 participant SFU thumbnail profile. The browser is a load generator,
 // not a measurement of remote client hardware or full-resolution all-to-all video.
 const extra=[];const accounts=[['minh',A],['jiwon',B],['qa-third',C],['qa-other',D]];
 for(let i=5;i<=12;i++){const id='qa-load-'+String(i).padStart(2,'0');await pool.query('INSERT INTO users(id,name) VALUES($1,$2)',[id,'Load QA '+i]);await svc.provision({id,name:'Load QA '+i,password:pw});const t=(await call('/api/auth/login',null,{user:id,password:pw})).token;extra.push(id);accounts.push([id,t])}
 const lg=(await call('/api/rooms',A,{kind:'group',name:'Synthetic twelve participant load QA',members:['jiwon','qa-third','qa-other',...extra]},201)).room;
 const lm=(await call('/api/meetings',A,draft(lg,'meeting'),201)).meeting,lp='/api/meetings/'+lm.id,ln=mediaRoom(lm.id,lm.generation);
 const loadContext=await browser.newContext({locale:'en-US',viewport:{width:1100,height:720}}),load=await loadContext.newPage();
 load.on('pageerror',e=>pageErrors.push(e.message.slice(0,200)));await load.goto(base);await load.addScriptTag({url:base+'/ui/v018/livekit-client.umd.js'});
 await load.evaluate(()=>{window.qaLoad=[];const host=document.createElement('div');host.style.cssText='position:fixed;inset:0;background:#fff;z-index:10000;display:grid;grid-template-columns:repeat(4,1fr)';document.body.append(host);window.qaLoadHost=host});
 async function addLoad(from,to){
  const grants=[];for(const [u,t] of accounts.slice(from,to)){if(u!=='minh')await call(lp,t,{action:'join'});grants.push(await call(lp+'/token',t,{}))}
  const begin=performance.now();
  await load.evaluate(async grants=>{
   const K=window.LivekitClient;
   for(let offset=0;offset<grants.length;offset+=3)await Promise.all(grants.slice(offset,offset+3).map(async g=>{
    const r=new K.Room({adaptiveStream:false,dynacast:true});
    await r.connect(g.url,g.token,{autoSubscribe:false});
    const c=document.createElement('canvas');c.width=160;c.height=90;const ctx=c.getContext('2d');let n=0;const draw=()=>{ctx.fillStyle='#26405d';ctx.fillRect(0,0,160,90);ctx.fillStyle='#fff';ctx.font='16px sans-serif';ctx.fillText('QA '+n++,20,45)};draw();const timer=setInterval(draw,125),track=c.captureStream(8).getVideoTracks()[0];
    await r.localParticipant.publishTrack(track,{source:K.Track.Source.Camera,simulcast:false,videoEncoding:{maxBitrate:80000,maxFramerate:8}});
    window.qaLoad.push({r,timer,track})
   }));
  },grants);
  await until(async()=>{const all=await media.participants(ln);return all.length===to&&all.every(p=>p.tracks.some(t=>Number(t.source)===1))},25000);
  const usage=(await exec('ps',['-p',String(lk.pid),'-o','%cpu=,rss='])).stdout.trim().split(/\s+/).map(Number);
  pass('sfu_'+to+'_participant_thumbnail_publish',{participants:to,actual_sfu:true,videoProfile:'160x90 / 8fps',allVideoTracksPublished:true,connectAndPublishSeconds:Math.round((performance.now()-begin)/100)/10,livekitCpuPercentOfOneCore:usage[0],livekitRssMiB:Math.round(usage[1]/1024)})
 }
 await addLoad(0,8);await addLoad(8,12);
 await load.evaluate(async()=>{
  const arr=window.qaLoad;for(let i=0;i<arr.length;i++){const x=arr[i],next=arr[(i+1)%arr.length];const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.style.width='160px';window.qaLoadHost.append(v);
   x.r.on(LivekitClient.RoomEvent.TrackSubscribed,(t,p,participant)=>{if(participant.identity===next.r.localParticipant.identity&&t.kind==='video')t.attach(v)});
   const peer=x.r.remoteParticipants.get(next.r.localParticipant.identity);const publication=[...peer.trackPublications.values()].find(p=>p.kind==='video');publication.setSubscribed(true);if(publication.track)publication.track.attach(v);
  }
 });
 await until(async()=>await load.evaluate(()=>[...window.qaLoadHost.querySelectorAll('video')].filter(v=>v.readyState>=2&&v.videoWidth>0).length===12),25000);
 pass('sfu_twelve_subscribers_decoded',{twelve_decoded_streams:true,subscription_profile:'one remote thumbnail per synthetic client'});
 await load.evaluate(async()=>{await Promise.all(window.qaLoad.map(async x=>{clearInterval(x.timer);x.track.stop();await x.r.disconnect()}));window.qaLoadHost.remove()});
 await loadContext.close();await call(lp,A,{action:'end'});
 // Recording worker state and retry test with a synthetic provider, not a real Egress recording.
 const {createMeetingRecordingWorker}=await import('../services/meeting-recording-worker.mjs');
 const {EgressStatus}=await import('livekit-server-sdk');
 const rid=randomUUID();
 await pool.query("INSERT INTO dice_meeting_recordings(id,meeting_id,requested_by,kind,state,egress_id) VALUES($1,$2,'minh','video','starting','synthetic-egress')",[rid,lm.id]);
 await pool.query("UPDATE dice_meetings SET recording_id=$2,recording_state='starting' WHERE id=$1",[lm.id,rid]);
 let providerState=EgressStatus.EGRESS_ACTIVE,archiveRuns=0;
 const worker=createMeetingRecordingWorker(pool,{media:{recordingStatus:async()=>({status:providerState}),recordingStop:async()=>{}},archive:{archive:async()=>{archiveRuns++;if(archiveRuns===1)throw Error('synthetic NAS unavailable');return {bytes:42,sha256:'a'.repeat(64),format:'hevc-mp4',durationSeconds:1}}}});
 await worker.runOnce();assert.equal((await pool.query('SELECT state FROM dice_meeting_recordings WHERE id=$1',[rid])).rows[0].state,'recording');
 providerState=EgressStatus.EGRESS_COMPLETE;await worker.runOnce();
 let rec=(await pool.query('SELECT state,retry_count,error_code FROM dice_meeting_recordings WHERE id=$1',[rid])).rows[0];assert.equal(rec.state,'processing');assert.equal(rec.retry_count,1);assert.ok(rec.error_code);
 await worker.runOnce();assert.equal(archiveRuns,1,'retry backoff');
 await pool.query('UPDATE dice_meeting_recordings SET next_attempt_at=now() WHERE id=$1',[rid]);await worker.runOnce();
 rec=(await pool.query('SELECT state,bytes FROM dice_meeting_recordings WHERE id=$1',[rid])).rows[0];assert.equal(rec.state,'ready');assert.equal(Number(rec.bytes),42);await worker.close();
 pass('recording_worker_mock_provider_retry',{provider_mock:true,starting_active_complete:true,backoff_verified:true,metadata_ready:true});
 if(fixtureArchive){
  const {readdir}=await import('node:fs/promises');let manifest;
  for(const d of await readdir(fixtureArchive.nas)){try{const m=JSON.parse(await readFile(join(fixtureArchive.nas,d,'manifest.json'),'utf8'));if(m.kind==='audio')manifest=m}catch{}}
  assert.ok(manifest);
  const r=manifest,rid=r.id,meetingId=a.id,recordPath='/api/meetings/'+meetingId+'/recordings/'+rid+'/file';
  await pool.query("INSERT INTO dice_meeting_recordings(id,meeting_id,requested_by,kind,state,bytes,sha256,format,duration_seconds) VALUES($1,$2,'minh','audio','ready',$3,$4,$5,$6)",[rid,meetingId,r.bytes,r.sha256,r.format,r.duration_seconds]);
  await pool.query("INSERT INTO dice_meeting_recording_members(recording_id,user_id,membership_epoch) SELECT $1,user_id,membership_epoch FROM dice_meeting_members WHERE meeting_id=$2 AND user_id='minh'",[rid,meetingId]);
  const getFile=(t,range,method='GET')=>fetch(base+recordPath,{method,headers:{...(t?{Authorization:'Bearer '+t}:{}),...(range?{Range:range}:{})},signal:AbortSignal.timeout(15000)});
  for(const [t,code] of [[null,401],[B,404],[D,403]]){const response=await getFile(t);assert.equal(response.status,code);await response.arrayBuffer()}
  const part=await getFile(A,'bytes=0-31');assert.equal(part.status,206);assert.equal((await part.arrayBuffer()).byteLength,32);assert.match(part.headers.get('Content-Range'),/^bytes 0-31\//);
  const bad=await getFile(A,'bytes=99999999999-');assert.equal(bad.status,416);await bad.arrayBuffer();
  const full=await getFile(A);assert.equal(full.status,200);const raw=Buffer.from(await full.arrayBuffer());const {createHash}=await import('node:crypto');assert.equal(createHash('sha256').update(raw).digest('hex'),r.sha256);
  assert.equal((await call('/api/meetings/'+meetingId,A)).meeting.recordings[0].downloadable,true);assert.ok(!(await call('/api/meetings/'+meetingId,B)).meeting.recordings.some(x=>x.id===rid));
  const playback=await browser.newContext({locale:'en-US'}),page=await playback.newPage();page.on('pageerror',e=>pageErrors.push(e.message.slice(0,200)));
  await page.goto(base+'/?meeting='+meetingId);await page.locator('[data-user=minh]').click();await page.locator('#mtg-archive-list').waitFor({timeout:15000});await page.locator('#mtg-archive-list button').first().click();
  await page.locator('#mtg-archive-preview audio').waitFor({timeout:15000});await until(async()=>await page.locator('#mtg-archive-preview audio').evaluate(e=>e.readyState>=1&&e.duration>0));
  await page.screenshot({path:out.replace(/\.json$/,'-recording.png')});await playback.close();
  pass('authorized_real_nas_recording_range_and_browser_playback',{nas_direct:true,anonymous_denied:true,unconsented_member_denied:true,outsider_denied:true,hash_verified:true,range_verified:true,opus_browser_metadata:true});
 }
 // Ring lifecycle without accepting: caller cancellation, recipient decline,
 // actual server deadline, preferences, and sample-tone playback.
 await pa.evaluate(id=>choose(rooms.find(r=>r.id===id)),direct.id);await pb.evaluate(id=>choose(rooms.find(r=>r.id===id)),direct.id);
 const silenceTab=await cb.newPage();silenceTab.on('pageerror',e=>pageErrors.push(e.message.slice(0,200)));await silenceTab.goto(base);await silenceTab.locator('[data-user=jiwon]').click();await silenceTab.locator('#app').waitFor();
 let callForTone=await call('/api/meetings',A,draft(direct,'call',{mode:'audio'}),201),tonePath='/api/meetings/'+callForTone.meeting.id;
 await until(async()=>await playing(pa,4)===1&&await playing(pb,3.2)+await playing(silenceTab,3.2)===1,15000);
 const ringingTab=(await playing(pb,3.2))?pb:silenceTab;
 await ringingTab.locator('#mtg-ring-silence').click();await until(async()=>await playing(pb)===0&&await playing(silenceTab)===0,4000);await delay(1200);assert.equal(await playing(pb)+await playing(silenceTab),0);assert.equal(await playing(pa,4),1);assert.equal((await call(tonePath,A)).meeting.state,'ringing');await silenceTab.close();

 await call(tonePath,A,{action:'cancel'});await until(async()=>await playing(pa)===0&&await playing(pb)===0,15000);
 pass('ringtone_silence_and_cancel',{silence_does_not_decline:true,cross_tab_silence:true,caller_ringback_stopped:true});
 callForTone=await call('/api/meetings',A,draft(direct,'call',{mode:'audio'}),201);tonePath='/api/meetings/'+callForTone.meeting.id;
 await until(async()=>await playing(pa,4)===1&&await playing(pb,3.2)===1,15000);
 await pb.locator('#mtg-decline-incoming').click();await until(async()=>await playing(pa)===0&&await playing(pb)===0,15000);assert.equal((await call(tonePath,A)).meeting.state,'declined');
 pass('ringtone_stops_on_decline',{both_silent:true});
 callForTone=await call('/api/meetings',A,draft(direct,'call',{mode:'audio'}),201);tonePath='/api/meetings/'+callForTone.meeting.id;
 await until(async()=>await playing(pa,4)===1&&await playing(pb,3.2)===1,15000);
 await pool.query("UPDATE dice_meetings SET ring_expires_at=now()+interval '2 seconds',version=version+1 WHERE id=$1",[callForTone.meeting.id]);
 await until(async()=>await playing(pa)===0&&await playing(pb)===0,20000);
 assert.equal((await call(tonePath,A)).meeting.state,'missed');
 pass('ringtone_stops_on_missed_deadline',{both_silent:true});
 await pb.locator('#mtg-open').click();await pb.locator('#mtg-settings-open').click();await pb.locator('#mtg-settings-nav [data-tab=general]').click();
 await pb.locator('#mtg-sound-enabled').uncheck();assert.equal(await pb.evaluate(()=>JSON.parse(localStorage.getItem('dice.mtg.sounds.jiwon')).enabled),false);
 await pb.locator('#mtg-sound-test').click();await until(()=>hasAudibleSignal(pb,3.2),6000);await until(async()=>await playing(pb)===0,7000);
 await pb.locator('#mtg-home-settings').press('Escape');await pb.locator('#nav-messages').click();
 callForTone=await call('/api/meetings',A,draft(direct,'call',{mode:'audio'}),201);tonePath='/api/meetings/'+callForTone.meeting.id;
 await pb.locator('#mtg-accept-incoming').waitFor({timeout:15000});assert.equal(await playing(pb),0);await pb.locator('#mtg-decline-incoming').click();
 await until(async()=>await playing(pa)===0,15000);
 pass('ringtone_preferences_and_preview',{persisted_disabled:true,explicit_test_audio:true,muted_ring_has_visual:true});
 const upcoming=(await call('/api/meetings',A,draft(group,'meeting',{title:'Reminder QA meeting',starts_at:new Date(Date.now()+180000).toISOString()}),201)).meeting,up='/api/meetings/'+upcoming.id;
 await pb.locator('#mtg-reminder').filter({hasText:'Reminder QA meeting'}).waitFor({timeout:15000});
 await call(up,A,{action:'reschedule',title:'Reminder QA moved',starts_at:new Date(Date.now()+900000).toISOString(),lobby:false,version:upcoming.version});
 await pb.locator('#mtg-reminder').waitFor({state:'hidden',timeout:15000});
 const movedSchedule=(await call(up,A)).meeting;
 await call(up,A,{action:'reschedule',title:'Reminder QA moved back',starts_at:new Date(Date.now()+180000).toISOString(),lobby:false,version:movedSchedule.version});
 await pb.locator('#mtg-reminder').filter({hasText:'Reminder QA moved back'}).waitFor({timeout:15000});
 await pb.locator('#mtg-reminder-open').click();await pb.locator('#mtg-detail-title').filter({hasText:'Reminder QA moved back'}).waitFor({timeout:15000});
 assert.equal((await call(up,B)).meeting.state,'scheduled');assert.equal((await media.participants(mediaRoom(upcoming.id,upcoming.generation))).length,0);
 await pb.locator('#mtg-reminder').waitFor({state:'hidden'});await call(up,A,{action:'cancel'});
 pass('scheduled_reminder_reschedule_and_dismiss',{five_minute_reminder:true,reschedule_clears:true,new_time_reminds:true,no_auto_media:true});

 assert.equal(pageErrors.length,0,JSON.stringify(pageErrors));pass('browser_no_uncaught_errors');
 await writeFile(out,JSON.stringify({status:'pass',results,limits:['synthetic isolated PG','same Mac, independent browser contexts','fake devices','no real screen-picker or Egress','no external-network/TURN test']},null,2)+'\n',{mode:0o600});
 }
}catch(e){console.error('Meeting integration failed:',e.message);await writeFile(out,JSON.stringify({status:'failed',results,error:e.message},null,2)+'\n',{mode:0o600});process.exitCode=1}
finally{
 await browser?.close().catch(()=>{});await svc?.close().catch(()=>{});await pool?.end().catch(()=>{});
 if(started)await docker(['stop',name],{timeout:15000}).catch(()=>{});
 if(lk&&lk.exitCode===null){lk.kill('SIGTERM');await Promise.race([new Promise(r=>lk.once('exit',r)),delay(3500)]);if(lk.exitCode===null)lk.kill('SIGKILL')}
 await lkLog?.close().catch(()=>{});await rm(tmp,{recursive:true,force:true})
}
