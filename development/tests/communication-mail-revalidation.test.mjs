import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../apps/web/v018/phase2-host.js',import.meta.url),'utf8');
const helper=readFileSync(new URL('../apps/web/v018/core.js',import.meta.url),'utf8').match(/function versionedStaticUiPath\(path\)\{[\s\S]*?\n\}/)?.[0];
assert.ok(helper,'The shared static path helper must be present');
function fixture(){
 let mounted=0,cleared=0,revoked=false,phase;
 const host={
  dataset:{},isConnected:true,visible:true,dialogOpen:true,
  querySelector(selector){return selector==='dialog[open]'&&this.dialogOpen?{}:null},
  getBoundingClientRect(){return {top:10,bottom:50,width:this.visible?100:0}}
 };
 const item={m:{id:'fixture-chat',typed_card_kind:'mail_share'},contents:{querySelector:()=>host},bubble:{classList:{add(){}}}};
 const timeline={addEventListener(){},getBoundingClientRect:()=>({top:0,bottom:200,height:200})};
 const module={
  async mountChatMailCard(){
   mounted++;
   if(phase){const pending=phase;phase=null;await pending;return true}
   if(revoked)module.clearChatMailCard(host);
   return !revoked;
  },
  clearChatMailCard(){host.dialogOpen=false;cleared++}
 };
 const env={appInfo:new Promise(()=>{}),uiLanguage:()=> 'en',fixtureModule:module,window:{diceSettingsUi:{},diceRegisterSettingsSection(){}},
  rendered:new Map([[item.m.id,item]]),document:{addEventListener(){},getElementById:id=>id==='dice-ui-assets'?null:timeline,querySelector:()=>({})}};
 runInNewContext(helper+'\n'+source.replace(/\}\)\(\);\s*$/, "capabilities.mail=true;mailModule=fixtureModule;})();"),env);
 return {host,window:env.window,block(){let release;phase=new Promise(r=>{release=r});return release},revoke(){revoked=true},counts:()=>({mounted,cleared})};
}

test('A forced Mail update queues another authorization check after an older request',async()=>{
 const f=fixture(),release=f.block();
 const first=f.window.diceRefreshMailCards();
 assert.equal(f.counts().mounted,1);
 f.revoke();
 await f.window.diceRefreshMailCards();
 assert.equal(f.host.dialogOpen,true);
 release();await first;
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(f.counts(),{mounted:2,cleared:1});
 assert.equal(f.host.dialogOpen,false);
});

test('Going offline clears the viewer and a subsequent scroll refresh stays offline',async()=>{
 const f=fixture(),release=f.block();
 const pending=f.window.diceRefreshMailCards();
 await f.window.diceRefreshMailCards({offline:true});
 await f.window.diceRefreshMailCards({force:false});
 release();await pending;
 assert.deepEqual(f.counts(),{mounted:1,cleared:1});
 assert.equal(f.host.dialogOpen,false);
 await f.window.diceRefreshMailCards({force:true});
 assert.equal(f.counts().mounted,2);
});
