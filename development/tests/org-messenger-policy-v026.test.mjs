import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultMessengerPolicy,validateMessengerPolicy,messagePolicyAllows} from '../services/postgres-org-messenger-policy.mjs';
test('organization messenger policy rejects malformed types and out-of-range settings',()=>{
 const base=defaultMessengerPolicy();assert.deepEqual(validateMessengerPolicy(base),base);
 for(const bad of [{group_limit:1},{group_limit:101},{group_limit:'3'},{edit_allowed:1},{recall_seconds:0},{edit_seconds:31536001},{revision:-1},{extra:1}])assert.throws(()=>validateMessengerPolicy({...base,...bad}),e=>e.status===400);
});
test('edit and recall policies are independent and time boundaries inclusive',()=>{
 const t=Date.parse('2026-01-01T00:00:00Z'),stamp=new Date(t).toISOString();
 const p={...defaultMessengerPolicy(),edit_seconds:10,recall_allowed:false};
 assert.equal(messagePolicyAllows(p,'edit',stamp,t+10000),true);
 assert.equal(messagePolicyAllows(p,'edit',stamp,t+10001),false);
 assert.equal(messagePolicyAllows(p,'recall',stamp,t),false);
 assert.equal(messagePolicyAllows(p,'edit','invalid',t),false);
 assert.equal(messagePolicyAllows(p,'edit',stamp,t-1),false);
 assert.equal(messagePolicyAllows(defaultMessengerPolicy(),'recall',stamp,t+999999999),true);
});
