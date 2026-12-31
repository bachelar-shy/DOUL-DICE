import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {createDice} from '../services/server.mjs';
test('unconfigured fixture and ordinary password pilot never advertise bounded-message capability',async()=>{
 for(const mode of ['fixture','pilot']){
  const app=createDice({database:':memory:',mode});
  try{const url=await app.start();const info=await (await fetch(url+'/api/info')).json();assert.equal(info.message_window_test,undefined)}finally{await app.close()}
 }
 assert.throws(()=>createDice({database:':memory:',messageWindowTest:true}),/dedicated test host/);
 assert.throws(()=>createDice({database:':memory:',mode:'pilot',messageWindowTest:true}),/dedicated test host/);
 assert.throws(()=>createDice({database:':memory:',messageWindowTest:'true'}),/dedicated test host/);
});
test('client fixture switch never turns on ordinary pilot; only precise server capability does',async()=>{
 const source=await readFile(new URL('../apps/web/v018/core.js',import.meta.url),'utf8');
 const parts=[source.match(/const testBoundedEntry=.*?;/)?.[0],source.match(/let serverBoundedEntry=false;\s*function applyBoundedMessageCapability\(info\)\{[^}]+\}/)?.[0],source.match(/function boundedEntryEnabled\(\)\{[^}]+\}/)?.[0]];
 assert.ok(parts.every(Boolean));
 for(const fixture of [false,true]){
  const api=runInNewContext("let loginMode='fixture';"+parts.join('\n')+";({set(info){loginMode=info.mode;applyBoundedMessageCapability(info)},enabled:boundedEntryEnabled})",{window:{__diceTestBoundedEntry:fixture}});
  assert.equal(api.enabled(),fixture);
  for(const info of [{mode:'pilot'}, {mode:'pilot',backend:'sqlite',message_window_test:true},{mode:'pilot',backend:'postgres-password-pilot',message_window_test:'true'},{mode:'pilot',backend:'postgres-password-pilot'}]){
   api.set(info);assert.equal(api.enabled(),false);
  }
  api.set({mode:'pilot',backend:'postgres-password-pilot',message_window_test:true});assert.equal(api.enabled(),true);
  api.set({mode:'fixture',backend:'sqlite',message_window_test:true});assert.equal(api.enabled(),fixture);
 }
 assert.match(source,/loginMode=info\.mode;applyBoundedMessageCapability\(info\)/);
});
