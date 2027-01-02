import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';
import {mailRoute} from '../services/mail/routes.mjs';
import {INTERNAL_OFFICE_ACCOUNTS,INTERNAL_OFFICE_AUTHORITY,createInternalOfficeFixtureProvisioner,internalOfficeTestEnabled,resolveInternalOfficeRecipient} from '../services/mail/internal-office-test.mjs';

test('internal office scope is immutable and contains exactly the ten synthetic identities',()=>{
 assert.equal(INTERNAL_OFFICE_ACCOUNTS.length,10);
 assert.deepEqual(INTERNAL_OFFICE_ACCOUNTS.map(x=>x.id),['qa-01','qa-02','qa-03','qa-04','qa-05','qa-06','dice-uat-07','dice-uat-08','dice-uat-09','dice-uat-10']);
 assert.equal(INTERNAL_OFFICE_ACCOUNTS.some(x=>x.id==='minh'),false);
 assert.ok(Object.isFrozen(INTERNAL_OFFICE_ACCOUNTS));assert.ok(INTERNAL_OFFICE_ACCOUNTS.every(x=>Object.isFrozen(x)&&x.address===x.id+'@office-simulation.dice-uat.invalid'));
 assert.equal(resolveInternalOfficeRecipient('QA-02@OFFICE-SIMULATION.DICE-UAT.INVALID').id,'qa-02');
 for(const address of ['minh@example.test','minh@office-simulation.dice-uat.invalid','qa-02@example.test','qa-11@office-simulation.dice-uat.invalid','qa-02@office-simulation.dice-uat.invalid.attacker.invalid'])assert.equal(resolveInternalOfficeRecipient(address),null);
});

test('feature gate is default off and fails closed for partial or non-pilot profiles',()=>{
 assert.equal(internalOfficeTestEnabled({}),false);
 assert.equal(internalOfficeTestEnabled({DICE_MODE:'pilot'}),false);
 assert.equal(internalOfficeTestEnabled({DICE_MODE:'pilot',DICE_SERVER_PROFILE:'dedicated-synthetic-uat'}),false);
 assert.equal(internalOfficeTestEnabled({DICE_MAIL_INTERNAL_UAT:'off'}),false);
 assert.equal(internalOfficeTestEnabled({DICE_MODE:'pilot',DICE_SERVER_PROFILE:'dedicated-synthetic-uat',DICE_MAIL_INTERNAL_UAT:'office-simulation-v1'}),true);
 for(const env of [{DICE_MAIL_INTERNAL_UAT:'office-simulation-v1'},{DICE_MODE:'fixture',DICE_SERVER_PROFILE:'dedicated-synthetic-uat',DICE_MAIL_INTERNAL_UAT:'office-simulation-v1'},{DICE_MODE:'pilot',DICE_SERVER_PROFILE:'other',DICE_MAIL_INTERNAL_UAT:'office-simulation-v1'}])assert.throws(()=>internalOfficeTestEnabled(env),/exact dedicated synthetic UAT server profile/);
});

test('disabled provisioning and native send route stay closed before database access',async()=>{
 const pool={query(){throw Error('unexpected query')},connect(){throw Error('unexpected connection')}};
 const provisioner=createInternalOfficeFixtureProvisioner(pool);
 await assert.rejects(provisioner.provision(),{status:503});
 const service=createPostgresMail(pool),response=mailRoute(service,{actor:'qa-01',method:'POST',url:new URL('http://localhost/api/phase2/v1/mail/drafts/'+randomUUID()+'/send'),body:async()=>({}),idempotencyKey:randomUUID()});
 await assert.rejects(response,{status:503});
 await assert.rejects(mailRoute({}, {actor:'qa-01',method:'POST',url:new URL('http://localhost/api/phase2/v1/mail/drafts/'+randomUUID()+'/send'),body:async()=>({}),idempotencyKey:randomUUID()}),{status:503});
});

test('mailbox authority constant remains distinct from the synthetic account scope label',()=>{
 assert.equal(INTERNAL_OFFICE_AUTHORITY,'dice-uat-office-simulation-v1');
 assert.match(INTERNAL_OFFICE_AUTHORITY,/^dice-uat-/);
});
