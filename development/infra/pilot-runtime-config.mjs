// Shared parsing and preflight for the existing single-organization pilot.
// The operator's private config is trusted; no credentials are logged.
import {statSync} from 'node:fs';
import {readPrivateReleaseFile} from '../services/private-release-files.mjs';
import {attendancePilotConfig} from '../services/attendance/pilot-config.mjs';
import {INTERNAL_OFFICE_ACCOUNTS,internalOfficeTestEnabled} from '../services/mail/internal-office-test.mjs';
export function readPilotConfiguration(file){
 const cfg=JSON.parse(readPrivateReleaseFile(file,1024*1024).toString('utf8'));
 if(!cfg||typeof cfg!=='object'||Array.isArray(cfg)||cfg.mode!=='existing-password-pilot'||
    cfg.host!=='127.0.0.1'||!Number.isInteger(cfg.port)||!Number.isInteger(cfg.pgPort)||
    cfg.pgPort<1||cfg.pgPort>65535||cfg.port!==18826||typeof cfg.identity!=='string'||
    typeof cfg.pgPassword!=='string'||cfg.pgPassword.length<32||cfg.pgDatabase!=='dice'||cfg.pgUser!=='dice_runtime')
  throw Error('Invalid dedicated pilot configuration');
 if(cfg.testPasswordPolicy!==undefined&&(cfg.testPasswordPolicy!=='test-eight-character'||!cfg.workplaceTest||!cfg.attendance||cfg.domainAdmin!==true))
  throw Error('Eight-character password policy requires the dedicated test-host configuration');
 const identity=statSync(cfg.identity);
 if(!identity.isFile()||(identity.mode&0o077))throw Error('Private identity database required');
 return cfg;
}
export function configuredWebReleaseOptions(cfg){
 if(cfg.webUiRelease===undefined)return {};
 if(!cfg.webUiRelease||typeof cfg.webUiRelease!=='object'||Array.isArray(cfg.webUiRelease)||
    cfg.phase2!==true||cfg.nativeTasks!==true||cfg.domainAdmin!==true||cfg.projectLinks!==true)
  throw Error('Configured web release requires authenticated Phase 2 pilot');
 return {standardWebCache:'configured-release',standardWebRelease:cfg.webUiRelease};
}
export function configuredAttendancePilot(cfg){
 const pilot=attendancePilotConfig(cfg.attendance);
 if(pilot&&cfg.domainAdmin!==true)throw Error('Attendance requires authenticated PostgreSQL domain administration');
 return pilot;
}

// Private broker config is the only opt-in source. The mail scope is enabled
// only on the explicitly named synthetic UAT profile with the existing
// loopback test runner and an 8444 Workplace test-host allowlist.
export function configuredInternalOfficeMailUat(cfg){
 const enabled=internalOfficeTestEnabled({mode:'pilot',profile:cfg.serverProfile,flag:cfg.mailInternalOfficeUat});
 if(!enabled)return false;
 const hosts=cfg.workplaceTest?.hosts;
 const actors=cfg.mailInternalOfficeUatActors;
 if(cfg.mode!=='existing-password-pilot'||cfg.testPasswordPolicy!=='test-eight-character'||
    !Array.isArray(hosts)||hosts.length<1||hosts.length>8||hosts.some(host=>typeof host!=='string'||!/^[a-z0-9.-]+:8444$/.test(host))||
    !Array.isArray(actors)||actors.length!==INTERNAL_OFFICE_ACCOUNTS.length||actors.some((id,index)=>id!==INTERNAL_OFFICE_ACCOUNTS[index].id)||
    cfg.attendance?.enabled!==true||cfg.phase2!==true||cfg.nativeTasks!==true||cfg.domainAdmin!==true||cfg.projectLinks!==true)
  throw Error('Internal Mail UAT requires the exact dedicated synthetic test runtime, Mail roster, and authenticated Phase 2');
 return true;
}

// This experimental messenger capability is confined to the already reviewed
// immutable dedicated test runtime profile. Ordinary pilots and formal service
// retain the existing event-sync path. No authentication policy is changed here.
export function configuredMessageWindowTest(cfg){
 if(cfg.testPasswordPolicy!=='test-eight-character'||cfg.mode!=='existing-password-pilot'||
    !cfg.workplaceTest||cfg.domainAdmin!==true||!cfg.attendance?.enabled||
    cfg.phase2!==true||cfg.nativeTasks!==true||cfg.projectLinks!==true||cfg.webUiRelease===undefined)return false;
 return configuredWebReleaseOptions(cfg).standardWebCache==='configured-release'&&!!configuredAttendancePilot(cfg);
}
export function configuredProjectMeetingLinksMode(cfg){
 const mode=cfg.projectMeetingLinksMode===undefined?'off':cfg.projectMeetingLinksMode;
 if(!['off','native_typed'].includes(mode))throw Error('Unsupported project meeting links policy');
 if(mode==='native_typed'&&(cfg.projectExecution!==true||cfg.phase2!==true||cfg.nativeTasks!==true||cfg.domainAdmin!==true||cfg.projectLinks!==true))
  throw Error('Project meeting links require authenticated Phase 2 and project execution');
 return mode;
}
export function configuredProjectDecisionExecutionContextMode(cfg){
 const mode=cfg.projectDecisionExecutionContextMode===undefined?'off':cfg.projectDecisionExecutionContextMode;
 if(!['off','internal_review'].includes(mode))throw Error('Unsupported project Decision execution context policy');
 if(mode==='internal_review'&&(cfg.projectExecution!==true||cfg.phase2!==true||cfg.nativeTasks!==true||cfg.domainAdmin!==true||cfg.projectLinks!==true))
  throw Error('Project Decision execution context requires authenticated Phase 2 and project execution');
 return mode;
}
