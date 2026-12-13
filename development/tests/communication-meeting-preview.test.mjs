import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../apps/web/v018/meeting-ui.js',import.meta.url),'utf8');
function preview({getMedia,AudioContext}){
 const inputs={video:{play:async()=>{}},meter:{},camera:{},mic:{},error:{}},dialog={open:true};
 for(const input of Object.values(inputs)){
  input.dataset={};input.attributes={};
  input.setAttribute=(key,value)=>{input.attributes[key]=value};
 }
 const $id=id=>inputs[id.replace('mtg-preview-','')];
 const env={appInfo:new Promise(()=>{}),document:{getElementById:$id},uiLanguage:()=> 'en',
  person:{id:'fixture-viewer'},window:{AudioContext},navigator:{mediaDevices:{getUserMedia:getMedia}},
  dialog,requestAnimationFrame(){assert.fail('No sample loop should start')},cancelAnimationFrame(){}};
 // A synthetic DOM invokes the real preview handlers without initializing meetings or the SDK.
 runInNewContext(source.replace(/\}\)\(\);\s*$/, `
   previewDialog=dialog;
   window.fixture={testPreview,stopPreview,testSpeaker};
  })();`),env);
 return {...env.window.fixture,inputs,dialog};
}
test('Permission denial is shown and a camera grant arriving after exit releases its track',async()=>{
 let resolve,stopped=0;
 const f=preview({getMedia:constraints=>constraints.audio?Promise.reject(Error('Permission denied')):new Promise(r=>{resolve=r})});
 await f.testPreview('audio');
 assert.equal(f.inputs.error.textContent,'Device test failed');
 assert.equal(f.inputs.mic.disabled,false);
 const pending=f.testPreview('video');
 f.dialog.open=false;f.stopPreview();
 resolve({getTracks:()=>[{stop(){stopped++}}]});
 await pending;
 assert.equal(stopped,1);
 assert.equal(f.inputs.video.srcObject,null);
 assert.equal(f.inputs.camera.attributes['aria-pressed'],'false');
});
test('Microphone initialization failure tears down the stream and Web Audio context',async()=>{
 let stopped=0,closed=0;
 const f=preview({
  getMedia:async()=>({getTracks:()=>[{stop(){stopped++}}]}),
  AudioContext:class{
   createAnalyser(){throw Error('Synthetic initializer failure')}
   async close(){closed++}
  }
 });
 await f.testPreview('audio');
 assert.equal(stopped,1);
 assert.equal(closed,1);
 assert.equal(f.inputs.error.textContent,'Device test failed');
 assert.equal(f.inputs.meter.value,0);
});
test('Closing during speaker resume does not start a tone',async()=>{
 let resume,closed=0,tones=0;
 const f=preview({getMedia:()=>assert.fail('Speaker must not acquire media'),AudioContext:class{
  state='suspended';
  resume(){return new Promise(r=>{resume=r})}
  createOscillator(){tones++;throw Error('Oscillator should not be started')}
  async close(){this.state='closed';closed++}
 }});
 const pending=f.testSpeaker();
 f.dialog.open=false;f.stopPreview();resume();
 await pending;
 assert.equal(tones,0);assert.equal(closed,1);
});
