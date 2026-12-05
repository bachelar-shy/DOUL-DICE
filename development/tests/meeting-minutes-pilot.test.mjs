import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleMinutes} from '../infra/meeting-minutes-pilot.mjs';
const source={id:'vi-1',speaker:'QA Speaker 1',language:'vi',start:0,end:3.2,text:'Nộp bản vẽ trước 3 giờ chiều thứ 2.'};
const suggestion={id:'vi-1',category:'action',translations:{vi:source.text,ko:'월요일 오후 3시 전에 도면을 제출합니다.',en:'Submit the drawing before 3 PM Monday.'}};
test('meeting draft preserves source, timing and semantic weekdays',()=>{
 const d=assembleMinutes([source],[suggestion]);assert.equal(d.status,'draft_for_human_review');assert.equal(d.items[0].source_text,source.text);assert.equal(d.items[0].speaker,source.speaker);assert.equal(d.items[0].end,source.end);assert.deepEqual(d.actions,['vi-1']);assert.equal(d.items[0].review_required,true);
});
test('meeting draft rejects missing source, hallucinated fields, changed numeric values and weekdays',()=>{
 assert.throws(()=>assembleMinutes([source],[]),/coverage/);
 assert.throws(()=>assembleMinutes([source],[{...suggestion,id:'vi-9'}]),/classification/);
 assert.throws(()=>assembleMinutes([source],[{...suggestion,assignee:'Invented name'}]),/classification/);
 assert.throws(()=>assembleMinutes([source],[{...suggestion,translations:{...suggestion.translations,en:'Submit the drawing before 4 PM Monday.'}}]),/numerical/);
 assert.throws(()=>assembleMinutes([source],[{...suggestion,translations:{...suggestion.translations,en:'Submit the drawing before 3 PM Tuesday.'}}]),/numerical/);
 assert.throws(()=>assembleMinutes([source],[{...suggestion,translations:{...suggestion.translations,ko:'오후 3시 전에 도면을 제출합니다.'}}]),/numerical/);
});
