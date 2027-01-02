import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readPilotConfiguration,configuredWebReleaseOptions,configuredMessageWindowTest,configuredProjectDecisionExecutionContextMode,configuredInternalOfficeMailUat} from '../infra/pilot-runtime-config.mjs';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiRelease} from '../services/web-ui-cache.mjs';
import {initializeLeaveCheckpoint} from '../leave/src/checkpoint-store.mjs';
import {workplaceTestSeed} from '../services/workplace-test.mjs';
import {readPrivateReleaseFile} from '../services/private-release-files.mjs';

function fixture(t){
 const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dice-pilot-config-')));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.chmodSync(dir,0o700);
 const file=path.join(dir,'runtime.json'),identity=path.join(dir,'dummy-identity.sqlite');
 fs.writeFileSync(identity,'synthetic only',{mode:0o600});
 const cfg={mode:'existing-password-pilot',host:'127.0.0.1',port:18826,pgPort:5432,pgDatabase:'dice',pgUser:'dice_runtime',pgPassword:'synthetic-test-value-not-used-for-authentication',identity,phase2:true,nativeTasks:true,domainAdmin:true,projectLinks:true};
 function write(value){fs.writeFileSync(file,JSON.stringify(value),{mode:0o600})}
 write(cfg);return {dir,file,cfg,write};
}
test('runtime config path enforces bounded private file and canonical trusted parents',t=>{
 const {dir,file,cfg}=fixture(t);assert.deepEqual(readPilotConfiguration(file),cfg);
 fs.chmodSync(file,0o644);assert.throws(()=>readPilotConfiguration(file),/Private, owned/);fs.chmodSync(file,0o600);
 const link=path.join(dir,'link.json');fs.symlinkSync(file,link);assert.throws(()=>readPilotConfiguration(link),/Private, owned/);
 const shared=path.join(dir,'shared');fs.mkdirSync(shared,{mode:0o777});fs.chmodSync(shared,0o777);
 const unsafe=path.join(shared,'config.json');fs.copyFileSync(file,unsafe);fs.chmodSync(unsafe,0o600);
 assert.throws(()=>readPilotConfiguration(unsafe),/Private, owned/);
 assert.throws(()=>readPrivateReleaseFile(file,1),/size invalid/);
});
test('configured release cannot opt in unless existing authenticated Phase 2 flags are enabled',t=>{
 const {cfg}=fixture(t);assert.deepEqual(configuredWebReleaseOptions(cfg),{});
 const opt={schema:1};
 assert.deepEqual(configuredWebReleaseOptions({...cfg,webUiRelease:opt}),{standardWebCache:'configured-release',standardWebRelease:opt});
 for(const k of ['phase2','nativeTasks','domainAdmin','projectLinks'])assert.throws(()=>configuredWebReleaseOptions({...cfg,[k]:false,webUiRelease:opt}));
 assert.throws(()=>configuredWebReleaseOptions({...cfg,webUiRelease:null}));
});
test('bounded messages are authorized only by a dedicated test profile and configured release',t=>{
 const {cfg}=fixture(t);
 const enabled={...cfg,webUiRelease:{schema:1},attendance:{enabled:true,publicOrigin:'https://dice-attendance.test',accounts:['synthetic-worker']},workplaceTest:{},testPasswordPolicy:'test-eight-character'};
 assert.equal(configuredMessageWindowTest(enabled),true);
 for(const key of ['testPasswordPolicy','webUiRelease','attendance','workplaceTest','domainAdmin','phase2','nativeTasks','projectLinks','mode']){
  const copy={...enabled};delete copy[key];assert.equal(configuredMessageWindowTest(copy),false,key);
 }
 assert.equal(configuredMessageWindowTest({...enabled,attendance:{...enabled.attendance,enabled:false}}),false);
});
test('P08 execution context config is exact, authenticated, and default-off',t=>{
 const {cfg}=fixture(t);assert.equal(configuredProjectDecisionExecutionContextMode(cfg),'off');
 const enabled={...cfg,projectExecution:true,projectDecisionExecutionContextMode:'internal_review'};
 assert.equal(configuredProjectDecisionExecutionContextMode(enabled),'internal_review');
 for(const key of ['projectExecution','phase2','nativeTasks','domainAdmin','projectLinks'])
  assert.throws(()=>configuredProjectDecisionExecutionContextMode({...enabled,[key]:false}));
 for(const value of [true,'on','all',null,'Internal_Review'])
  assert.throws(()=>configuredProjectDecisionExecutionContextMode({...enabled,projectDecisionExecutionContextMode:value}));
});
test('internal Mail UAT is explicit, profile-bound, default-off, and limited to test hosts',t=>{
 const {cfg}=fixture(t);
 assert.equal(configuredInternalOfficeMailUat(cfg),false);
 const enabled={...cfg,serverProfile:'dedicated-synthetic-uat',mailInternalOfficeUat:'office-simulation-v1',mailInternalOfficeUatActors:['qa-01','qa-02','qa-03','qa-04','qa-05','qa-06','dice-uat-07','dice-uat-08','dice-uat-09','dice-uat-10'],testPasswordPolicy:'test-eight-character',attendance:{enabled:true},workplaceTest:{hosts:['dice-uat.example.invalid:8444'],accounts:['leave-reviewer','leave-alternate']}};
 assert.equal(configuredInternalOfficeMailUat(enabled),true);
 for(const key of ['serverProfile','mailInternalOfficeUatActors','testPasswordPolicy','attendance','workplaceTest','phase2','nativeTasks','domainAdmin','projectLinks']){
  const copy={...enabled};delete copy[key];assert.throws(()=>configuredInternalOfficeMailUat(copy),/dedicated synthetic/);
 }
 for(const flag of ['on','true','office-simulation-v2',true])assert.throws(()=>configuredInternalOfficeMailUat({...enabled,mailInternalOfficeUat:flag}));
 for(const hosts of [[],['dice-uat.example.invalid:443'],['example.invalid:8444','bad host:8444']])
  assert.throws(()=>configuredInternalOfficeMailUat({...enabled,workplaceTest:{hosts}}),/dedicated synthetic/);
 for(const actors of [enabled.mailInternalOfficeUatActors.slice(0,9),[...enabled.mailInternalOfficeUatActors,'minh'],[...enabled.mailInternalOfficeUatActors].reverse()])
  assert.throws(()=>configuredInternalOfficeMailUat({...enabled,mailInternalOfficeUatActors:actors}),/dedicated synthetic/);
 assert.equal(configuredInternalOfficeMailUat({...enabled,mailInternalOfficeUat:'off'}),false);
});
test('actual pilot runner config-only entrypoint validates active bytes without starting a service',t=>{
 const {dir,file,cfg,write}=fixture(t);
 const entry=fileURLToPath(new URL('../infra/run-pg-password-pilot.mjs',import.meta.url));
 const run=()=>spawnSync(process.execPath,[entry,'--verify-web-ui-config',file],{encoding:'utf8',timeout:15000});
 let r=run();assert.equal(r.status,0,r.stderr);
 assert.deepEqual(JSON.parse(r.stdout),{status:'CONFIG_PREFLIGHT_PASS',enabled:false,build:null,generation:null,legacyBuild:null});
 write({...cfg,projectExecution:true,projectDecisionExecutionContextMode:'internal_review'});
 r=run();assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout),{status:'CONFIG_PREFLIGHT_PASS',enabled:false,build:null,generation:null,legacyBuild:null,projectDecisionExecutionContextMode:'internal_review'});
 assert.ok(!r.stdout.includes(cfg.pgPassword));
 write({...cfg,projectDecisionExecutionContextMode:'on'});r=run();assert.notEqual(r.status,0);assert.match(r.stderr,/Unsupported project Decision execution context policy/);assert.ok(!r.stderr.includes(cfg.pgPassword));
 write(cfg);
 const release=createWebUiRelease(loadDesktopUiRoutes());
 const artifactDirectory=path.join(dir,'artifacts');fs.mkdirSync(artifactDirectory,{mode:0o700});
 fs.writeFileSync(path.join(artifactDirectory,release.build+'.json'),JSON.stringify(release),{mode:0o600});
 const webUiRelease={schema:1,generation:7,activeBuild:release.build,artifactDirectory,retainedBuilds:[]};
 write({...cfg,webUiRelease});
 r=run();assert.equal(r.status,0,r.stderr);
 assert.deepEqual(JSON.parse(r.stdout),{status:'CONFIG_PREFLIGHT_PASS',enabled:true,build:release.build,generation:7,legacyBuild:null});
 const attendance={enabled:true,publicOrigin:'https://dice-attendance.test',accounts:['synthetic-worker']};
 write({...cfg,webUiRelease,attendance});
 r=run();assert.equal(r.status,0,r.stderr);
 assert.deepEqual(JSON.parse(r.stdout),{status:'CONFIG_PREFLIGHT_PASS',enabled:true,build:release.build,generation:7,legacyBuild:null,attendanceEnabled:true});
 assert.ok(!r.stdout.includes(attendance.accounts[0]));
 const workplaceTest={checkpointPath:path.join(dir,'leave.sqlite'),hosts:['workplace.example.invalid:8444'],accounts:['fixture-reviewer','fixture-alternate'],reviewer:'fixture-reviewer',alternate:'fixture-alternate'};
 initializeLeaveCheckpoint(workplaceTest.checkpointPath,{state:workplaceTestSeed('2026-12-21',workplaceTest),source:{kind:'verified-seed-only',evidenceSha256:'a'.repeat(64),runtimeSha256:'b'.repeat(64)}});
 write({...cfg,webUiRelease,attendance,workplaceTest});
 r=run();assert.equal(r.status,0,r.stderr);assert.ok(!r.stdout.includes(workplaceTest.reviewer));
 write({...cfg,testPasswordPolicy:'test-eight-character'});
 r=run();assert.notEqual(r.status,0);assert.match(r.stderr,/dedicated test-host configuration/);
 write({...cfg,webUiRelease,attendance,workplaceTest,testPasswordPolicy:'unexpected'});
 r=run();assert.notEqual(r.status,0);assert.match(r.stderr,/dedicated test-host configuration/);
 write({...cfg,webUiRelease,attendance,workplaceTest,testPasswordPolicy:'test-eight-character'});
 r=run();assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).messageWindowTest,true);
 write({...cfg,webUiRelease,attendance,workplaceTest,testPasswordPolicy:'test-eight-character',serverProfile:'dedicated-synthetic-uat',mailInternalOfficeUat:'office-simulation-v1',mailInternalOfficeUatActors:['qa-01','qa-02','qa-03','qa-04','qa-05','qa-06','dice-uat-07','dice-uat-08','dice-uat-09','dice-uat-10']});
 r=run();assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).internalOfficeMailUat,true);
 assert.ok(!r.stdout.includes(cfg.pgPassword));
 write({...cfg,webUiRelease,attendance,workplaceTest:{...workplaceTest,alternate:'other'}});
 r=run();assert.notEqual(r.status,0);assert.match(r.stderr,/Invalid Workplace test configuration/);
 write({...cfg,webUiRelease,workplaceTest});
 r=run();assert.notEqual(r.status,0);assert.match(r.stderr,/Workplace test requires the configured Attendance pilot/);
 write({...cfg,webUiRelease,attendance:{...attendance,publicOrigin:'http://dice-attendance.test'}});
 r=run();assert.notEqual(r.status,0);assert.match(r.stderr,/Invalid Attendance HTTPS origin/);
 write({...cfg,webUiRelease:{...webUiRelease,activeBuild:'0'.repeat(64)}});
 r=run();assert.notEqual(r.status,0);assert.ok(!r.stdout.includes('CONFIG_PREFLIGHT_PASS'));
 assert.ok(!r.stderr.includes(cfg.pgPassword));
});
