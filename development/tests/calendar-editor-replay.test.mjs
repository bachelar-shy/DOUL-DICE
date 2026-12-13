import assert from 'node:assert/strict';
import test from 'node:test';
import {change,owner,keys,edits,validateTrace} from './calendar-editor-replay.mjs';

test('Chrome 250 trace, both cancels, UTC precision through service validators and four exact weekly projections',()=>{
 assert.equal(validateTrace().length,4);
});
test('route forwards actor, occurrence key, fresh operation and revision values to service boundary',async()=>{
 const service={updateEvent:(...args)=>args,recurrence:{exception:(...args)=>args}};
 const data={expectedRevision:1,patch:edits[0]},id='fixture',cancel={expectedRevision:0,expectedSeriesRevision:3,expectedEventRevision:1,state:'cancelled'};
 const patch=await change(service,owner,id,'PATCH',data);
 const exception=await change(service,owner,id,'POST',cancel,keys[0]);
 assert.deepEqual(patch.slice(0,-1),[owner,id,data]);assert.deepEqual(exception.slice(0,-1),[owner,id,keys[0],cancel]);
 assert.notEqual(patch.at(-1),exception.at(-1));
});
