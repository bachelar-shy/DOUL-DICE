import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeSegmentedTranslationProvider,segmentText} from '../services/segmented-translation.mjs';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/translation-regression-v014.json',import.meta.url)));
const fakeDetect=async arr=>arr.map(s=>({language:/[\uac00-\ud7a3]/.test(s)?'ko':/[ăâđêôơư]|[ếễộệộịạ]/iu.test(s)?'vi':'en',confidence:0.99}));
const expected=[
 '또럼 베트남 공산당 총비서 겸 국가주석이 베트남을 공식 방문한 벨라루스 알렉산드르 루카셴코 대통령 환영식을 주재했습니다.',
 '오늘 오전 국회의사당에서 열린 환영식에서 또럼 총비서 겸 국가주석과 알렉산드르 루카셴코 대통령은 국기 게양식과 베트남 인민군 의장대 사열을 진행했습니다.',
 '환영식 이후 양국 정상은 회담을 진행하고 협력 문서 교환을 참관한 뒤 기자단과 만났습니다.'
];
test('three-sentence regression fixture: every unit translated and paragraph breaks retained',async()=>{
 let n=0;const p=makeSegmentedTranslationProvider({detect:fakeDetect,generate:async()=>expected[n++]});
 assert.equal(segmentText(fixture.text).filter(x=>x.text).length,3);
 const out=await p(fixture.text,'ko');assert.equal(out.text,expected.join('\n\n'));assert.equal(n,3);assert.equal(out.source,'vi')
});
test('wrong language or incomplete units cause retry, then fail closed',async()=>{
 let n=0;const wrong=makeSegmentedTranslationProvider({detect:fakeDetect,generate:async({text})=>{n++;return text}});
 await assert.rejects(wrong(fixture.text,'ko'),/language or completeness/);assert.equal(n,2);
 const clipped=makeSegmentedTranslationProvider({detect:fakeDetect,generate:async()=> '번역'});
 await assert.rejects(clipped(fixture.text,'ko'),/language or completeness/);
 let calls=0;const omitted=makeSegmentedTranslationProvider({detect:fakeDetect,generate:async()=>{calls++;return calls===1?expected[0]:''}});
 await assert.rejects(omitted(fixture.text,'ko'),/language or completeness/);assert.equal(calls,3)
});
test('same-language, numeric preservation, and complete retry',async()=>{
 let n=0;const p=makeSegmentedTranslationProvider({detect:fakeDetect,generate:async()=>{n++;return n===1?'도면을 검토하세요.':'15시에 도면을 검토하세요.'}});
 assert.deepEqual(await p('도면 검토 회의','ko'),{text:'도면 검토 회의',source:'ko'});assert.equal(n,0);
 assert.equal((await p('Vui lòng xem bản vẽ lúc 15 giờ.','ko')).text,'15시에 도면을 검토하세요.');assert.equal(n,2)
});

test('numbered batches reject missing or reordered units and fall back safely',async()=>{
 const {parseNumberedTranslations}=await import('../services/segmented-translation.mjs');
 assert.deepEqual(parseNumberedTranslations('[1] one\n2. two',2),['one','two']);
 assert.equal(parseNumberedTranslations('1. one',2),null);
 assert.equal(parseNumberedTranslations('2. two\n1. one',2),null);
 let calls=0;
 const p=makeSegmentedTranslationProvider({detect:fakeDetect,generateBatch:async()=>[expected[0]],generate:async()=>expected[calls++]});
 assert.equal((await p(fixture.text,'ko')).text,expected.join('\n\n'));assert.equal(calls,3);
 const p2=makeSegmentedTranslationProvider({detect:fakeDetect,generateBatch:async()=>[expected[0],fixture.text.split('\n\n')[1],expected[2]],generate:async()=>expected[1]});
 assert.equal((await p2(fixture.text,'ko')).text,expected.join('\n\n'));
});

test('construction translation rejects a changed decimal position, time or dimension before returning',async()=>{
 const input='Review the footing at 15:30, slope 1.05%, and level −2.5 m.';
 const expected='15:30에 기초를 검토하고 경사 1.05%와 레벨 -2.5 m를 확인하세요.';
 for(const incorrect of [
  '15:30에 기초를 검토하고 경사 10.5%와 레벨 -2.5 m를 확인하세요.',
  '15:03에 기초를 검토하고 경사 1.05%와 레벨 -2.5 m를 확인하세요.',
  '15:30에 기초를 검토하고 경사 1.05%와 레벨 2.5 m를 확인하세요.'
 ]){
  let attempts=0;
  const provider=makeSegmentedTranslationProvider({detect:fakeDetect,generate:async()=>attempts++?expected:incorrect});
  assert.equal((await provider(input,'ko')).text,expected);
  assert.equal(attempts,2);
 }
});

test('preserves technical drawing identifiers while allowing decimal punctuation for short fractions',async()=>{
 const input='Review drawing S-204 before checking the 2,25% slope.';
 const expected='경사 2.25 %를 확인하기 전에 도면 S-204를 검토하십시오.';
 let attempts=0;
 const provider=makeSegmentedTranslationProvider({detect:fakeDetect,generate:async()=>attempts++?expected:expected.replace('S-204','A-204')});
 assert.equal((await provider(input,'ko')).text,expected);
 assert.equal(attempts,2);
});

test('sends only matched construction terms as local model guidance',async t=>{
 const {accurateLocalGenerate}=await import('../services/segmented-translation.mjs');
 const fetch=t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(url,'http://127.0.0.1:11434/api/chat');
  const [system,user]=JSON.parse(options.body).messages;
  assert.match(system.content,/bản vẽ hoàn công → as-built drawings/u);
  assert.doesNotMatch(system.content,/fire protection system/u);
  assert.equal(user.content,'Kiểm tra bản vẽ hoàn công.');
  return {ok:true,json:async()=>({done:true,message:{content:'Review the as-built drawings.'}})};
 });
 assert.equal(await accurateLocalGenerate({text:'Kiểm tra bản vẽ hoàn công.',source:'vi',target:'en',timeoutMs:1000,attempt:0}),'Review the as-built drawings.');
 assert.equal(fetch.mock.callCount(),1);
});
