import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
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
 assert.equal(internalOfficeTestEnabled({flag:'off'}),false);
 assert.equal(internalOfficeTestEnabled({mode:'pilot',profile:'dedicated-synthetic-uat'}),false);
 assert.equal(internalOfficeTestEnabled({mode:'pilot',profile:'dedicated-synthetic-uat',flag:'office-simulation-v1'}),true);
 for(const config of [{flag:'office-simulation-v1'},{mode:'fixture',profile:'dedicated-synthetic-uat',flag:'office-simulation-v1'},{mode:'pilot',profile:'other',flag:'office-simulation-v1'}])assert.throws(()=>internalOfficeTestEnabled(config),/exact dedicated synthetic UAT server profile/);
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

test('root operation manifest pins exact account and schema scope without runtime grants',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../infra/mail-internal-office-uat-operation-v1.json',import.meta.url),'utf8'));
 assert.deepEqual(manifest.accounts,INTERNAL_OFFICE_ACCOUNTS.map(x=>x.id));
 assert.deepEqual(manifest.requiredSchema,{core:18,tasks:4,mail:1});
 assert.deepEqual(manifest.orderedSql,['postgres/mail-internal-office-uat-v1.sql','postgres/mail-internal-office-uat-provision-v1.sql']);
 assert.equal(manifest.brokerSequence[2],'backupAndVerify-paired-postgres-and-identity');
 assert.ok(manifest.brokerSequence.indexOf('root-admin-apply-ordered-sql-in-separate-transactions')>manifest.brokerSequence.indexOf('backupAndVerify-paired-postgres-and-identity'));
 assert.match(manifest.rollback,/Restore the paired pre-operation backup only through the broker/);
 const migration=readFileSync(new URL('../infra/postgres/mail-internal-office-uat-v1.sql',import.meta.url),'utf8');
 const provision=readFileSync(new URL('../infra/postgres/mail-internal-office-uat-provision-v1.sql',import.meta.url),'utf8');
 for(const [name,content] of [['postgres/mail-internal-office-uat-v1.sql',migration],['postgres/mail-internal-office-uat-provision-v1.sql',provision]])
  assert.equal(createHash('sha256').update(content).digest('hex'),manifest.sqlSha256[name]);
 assert.match(migration,/GRANT SELECT,INSERT ON dice_mail\.internal_deliveries TO dice_mail_runtime/);
 assert.match(migration,/GRANT SELECT,INSERT ON dice_mail\.internal_delivery_copies TO dice_mail_runtime/);
 assert.doesNotMatch(migration,/GRANT .*\b(mailboxes|sender_identities|mailbox_grants|internal_office_uat_provision_receipts)\b/i);
 assert.doesNotMatch(provision,/\bGRANT\b/i);
 assert.ok(provision.indexOf("IF current_user IN ('dice_runtime','dice_mail_runtime')")<provision.indexOf("public.dice_meta"));
 assert.match(provision,/current_user IN \('dice_runtime','dice_mail_runtime'\)/);
 assert.match(provision,/pg_advisory_xact_lock/);
});
