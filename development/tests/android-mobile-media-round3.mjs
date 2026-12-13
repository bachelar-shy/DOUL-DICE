import assert from 'node:assert/strict';
export async function checkMobileMedia({browser,base,direct,pass,call,A,B,media,mediaRoom,until,out}){
 const opts={locale:'en-US',viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true,permissions:['camera','microphone']};
 const ca=await browser.newContext(opts),cb=await browser.newContext(opts);
 const pa=await ca.newPage(),pb=await cb.newPage(),errors=[];
 for(const p of [pa,pb]){p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))}
 try{
  await Promise.all([pa.goto(base+'/android'),pb.goto(base+'/android')]);
  await Promise.all([pa.locator('[data-user=minh]').click(),pb.locator('[data-user=jiwon]').click()]);
  for(const p of [pa,pb]){
   await p.locator('#app.rooms-open:not(.hidden)').waitFor();
   const hint=p.locator('.mob-coachmark');if(await hint.isVisible())await hint.getByRole('button',{name:'Got it',exact:true}).click();
   await p.locator('#rooms [data-room='+JSON.stringify(direct.id)+']').click();
   await p.locator('#mtg-call-menu-toggle').waitFor();
  }
  await pa.locator('#mtg-call-menu-toggle').click();await pa.locator('#mtg-video-call').click();
  await pb.locator('#mtg-accept-incoming').waitFor({timeout:20000});await pb.locator('#mtg-accept-incoming').click();
  await Promise.all([pa,pb].map(p=>p.locator('#mtg-media-status').filter({hasText:'Connected'}).waitFor({timeout:30000})));
  const active=(await call('/api/meetings',A)).meetings.find(m=>m.room_id===direct.id&&m.state==='active');assert.ok(active);
  const path='/api/meetings/'+active.id;
  for(const p of [pa,pb]){await p.locator('#mtg-mic').click();await p.locator('#mtg-camera').click()}
  await until(async()=>{for(const p of [pa,pb])if(!(await p.evaluate(()=>[...document.querySelectorAll('#mtg-grid video')].filter(v=>v.readyState>=2&&v.videoWidth>0).length>=2)))return false;return true},30000);
  const parts=await media.participants(mediaRoom(active.id,active.generation));assert.equal(parts.length,2);assert.ok(parts.every(p=>p.tracks.length>=2));
  pass('android_phone_two_client_livekit_audio_video',{phone_viewport:393,actual_sfu:true,synthetic_devices:true,participants:2,decoded_video:true});
  await Promise.all([pa,pb].map(p=>p.locator('#mtg-chat-toggle').click()));
  await pa.locator('#mtg-chat-input').fill('Synthetic phone meeting chat');await pa.locator('#mtg-chat-send').click();
  await pb.locator('#mtg-chat-log').getByText('Synthetic phone meeting chat',{exact:true}).waitFor();
  await pb.locator('#mtg-chat-input').fill('Phone meeting reply');await pb.locator('#mtg-chat-send').click();
  await pa.locator('#mtg-chat-log').getByText('Phone meeting reply',{exact:true}).waitFor();
  for(const p of [pa,pb]){await p.evaluate(()=>window.diceMobileBack());await p.locator('#mtg-side').waitFor({state:'hidden'})}
  await pa.locator('#mtg-participants-toggle').click();assert.equal(await pa.locator('#mtg-participants .mtg-member').count(),2);
  await pa.evaluate(()=>window.diceMobileBack());await pa.locator('#mtg-side').waitFor({state:'hidden'});
  const end=await pa.locator('#mtg-end').boundingBox();assert.ok(end&&end.x>=0&&end.x+end.width<=394);
  pass('android_phone_meeting_chat_participants_back',{two_way_data:true,participants:2,back_closes_panel:true,end_visible:true});
  await pa.screenshot({path:out.replace(/\.json$/,'-phone-call.png')});
  await call(path,A,{action:'end'});await until(async()=>(await call(path,B)).meeting.state==='ended');assert.equal((await media.participants(mediaRoom(active.id,active.generation))).length,0);
  pass('android_phone_meeting_end_cleanup',{end_via_authorized_api:true,media_room_empty:true});
  assert.deepEqual(errors,[]);
 }finally{await ca.close();await cb.close()}
}
