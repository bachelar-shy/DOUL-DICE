import {test} from 'node:test';import assert from 'node:assert/strict';
import {taskHistory} from '../services/tasks/level1-history.mjs';import {replayTaskHistory} from '../services/tasks/history-replay.mjs';
const a={id:'a',revision:1,title:'Fixture',status:'active',updated_at:new Date('2026-12-06T03:00Z')},b={...a,revision:2,title:'Revised'};
const events=[{revision:1,details:taskHistory({after:a})},{revision:2,details:taskHistory({before:a,after:b})}];
test('complete versioned history reconstructs state independently of order',()=>{const r=replayTaskHistory(events.slice().reverse());assert.equal(r.complete,true);assert.equal(r.revision,2);assert.equal(r.state.title,'Revised')});
test('description changes remain in append-only history and old snapshots default empty',()=>{
 const initial={...a,description:''},changed={...initial,revision:2,description:'Synthetic detail'};
 const updated=replayTaskHistory([{revision:1,details:taskHistory({after:initial})},{revision:2,details:taskHistory({before:initial,after:changed})}]);
 assert.equal(updated.complete,true);assert.deepEqual(updated.state.description,'Synthetic detail');
 const legacy={...taskHistory({after:a})};delete legacy.initial.description;
 const old=replayTaskHistory([{revision:1,details:legacy}]);assert.equal(old.complete,true);assert.equal(old.state.description,'');
});
test('gaps, unknown versions and before mismatch never become reconstructed facts',()=>{for(const e of [[events[1]],[{revision:1,details:{}},events[1]],[events[0],{revision:2,details:{history_version:1,changes:{title:{before:'wrong',after:'wrong'}}}}]]){const r=replayTaskHistory(e);assert.equal(r.complete,false);assert.equal(r.state,null);assert.ok(r.issues.length)}});
