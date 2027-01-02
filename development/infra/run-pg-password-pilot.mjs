// Existing accounts use their established password verifier. No synthetic login,
// no public bind and no implicit database creation.
import {readFile,stat} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
import {configureTestPasswordPolicy} from '../services/password-policy.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {createConfiguredTranslationProvider} from '../services/openai-translation.mjs';
import {createTranslationUsageMeter} from '../services/translation-usage.mjs';
import {createPostgresMeetings} from '../services/postgres-meetings.mjs';
import {createLiveKitMedia} from '../services/meeting-media.mjs';
import {createRecordingReader} from '../services/recording-reader.mjs';
import {createPostgresTasks} from '../services/tasks/postgres-tasks.mjs';
import {createDoulAI} from '../services/ai/runtime.mjs';
import {createDocumentRepository} from '../services/documents/repository.mjs';
import {createPhase2Runtime} from '../services/phase2/runtime.mjs';
import {createPostgresFeedbackHost} from '../services/feedback/postgres-host.mjs';
import {createImageDecodeVerifier} from '../services/feedback/image-decode.mjs';
import {deriveFeedbackEncryption} from '../services/feedback/repository-postgres.mjs';
import {createProjectExecutionHost} from '../services/project-execution/host.mjs';
import {createExecutionMeetingLinks} from '../services/project-execution/meeting-links.mjs';
import {createAttachmentCipher} from '../services/mail/attachment-crypto.mjs';
import {openNativeOidcRegistry} from '../services/task-integration/native-oidc-registry.mjs';
import {createNativeOidcProvider} from '../services/task-integration/native-oidc-routes.mjs';
import {openDesktopRelease} from '../services/desktop-release.mjs';
import {readPilotConfiguration,configuredWebReleaseOptions,configuredAttendancePilot,configuredMessageWindowTest,configuredProjectMeetingLinksMode,configuredProjectDecisionExecutionContextMode,configuredInternalOfficeMailUat} from './pilot-runtime-config.mjs';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {openConfiguredWebUiCache} from '../services/web-ui-cache.mjs';
import {parseWorkplaceTestConfig} from '../services/workplace-test.mjs';
import {openLeaveCheckpoint} from '../leave/src/checkpoint-store.mjs';
const preflight=process.argv[2]==='--verify-web-ui-config';
if(process.argv.length!==(preflight?4:3))throw Error('Private runtime configuration required');
const file=resolve(process.argv[preflight?3:2]||'');
const cfg=readPilotConfiguration(file);
const webReleaseOptions=configuredWebReleaseOptions(cfg);
const attendancePilot=configuredAttendancePilot(cfg);
const messageWindowTest=configuredMessageWindowTest(cfg);
const projectMeetingLinksMode=configuredProjectMeetingLinksMode(cfg);
const projectDecisionExecutionContextMode=configuredProjectDecisionExecutionContextMode(cfg);
const internalOfficeMailUat=configuredInternalOfficeMailUat(cfg);
if(cfg.workplaceTest!==undefined){
 if(!attendancePilot)throw Error('Workplace test requires the configured Attendance pilot');
 const workplace=parseWorkplaceTestConfig(cfg.workplaceTest);
 const checkpoint=openLeaveCheckpoint(workplace.checkpointPath,workplace,{readOnly:true});
 checkpoint.close();
}
if(preflight){
 // Exact entrypoint and config parsing, no database connection, no service
 // bind or activation, no printing secrets. Not architecture/release approval.
 const cache=cfg.webUiRelease===undefined?null:openConfiguredWebUiCache(loadDesktopUiRoutes(),cfg.webUiRelease,{serverVersion:'0.9.14',capabilities:{phase2:cfg.phase2===true,projectExecution:cfg.projectExecution===true}});
 console.log(JSON.stringify({status:'CONFIG_PREFLIGHT_PASS',enabled:!!cache,build:cache?.build??null,generation:cache?.generation??null,legacyBuild:cache?.legacyBuild??null,...(attendancePilot?{attendanceEnabled:true}:{}),...(messageWindowTest?{messageWindowTest:true}:{}),...(internalOfficeMailUat?{internalOfficeMailUat:true}:{}),...(projectMeetingLinksMode==='native_typed'?{projectMeetingLinksMode}:{}),...(projectDecisionExecutionContextMode==='internal_review'?{projectDecisionExecutionContextMode}:{})}));
 process.exit(0);
}
configureTestPasswordPolicy(cfg.testPasswordPolicy);
const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const pool=new pg.Pool({host:cfg.host,port:cfg.pgPort,user:cfg.pgUser,password:cfg.pgPassword,database:cfg.pgDatabase,max:12,connectionTimeoutMillis:3000,application_name:'dice-existing-password-pilot'});
pool.on('error',()=>console.error('PostgreSQL connection interrupted'));
let svc,oidcRegistry,closing=false;
async function stop(){
 if(closing)return;closing=true;
 try{await svc?.close()}finally{oidcRegistry?.close();await pool.end()}
}
try{
 if((await pool.query("SELECT value FROM dice_meta WHERE key='legacy_migration'")).rows[0]?.value!=='verified-schema15')throw Error('Verified migration target required');
 let translationProvider=null;const translationUsage=createTranslationUsageMeter(pool);
 if(cfg.translationAPI?.enabled===true)try{
  translationProvider=await createConfiguredTranslationProvider({config:cfg.translationAPI,usageMeter:translationUsage});
  if(!await translationUsage.start())console.warn('Translation cost metering is not ready; existing translation remains enabled');
 }catch{console.warn('Approved OpenAI translation configuration unavailable; translation disabled')}
 // Production translation is API-only. A legacy localTranslation flag is never a fallback.
 console.log(JSON.stringify({status:'translation-provider',enabled:!!translationProvider,provider:translationProvider?.providerName??'disabled'}));
 const translationCache=!!translationProvider&&cfg.translationAPI?.persistentCache===true;
 if(translationCache&&!(await pool.query("SELECT to_regclass('public.dice_message_translation_cache') IS NOT NULL AS ready")).rows[0]?.ready)throw Error('Translation cache migration not ready');
 const core=createPostgresMessages(pool,{translationProvider,translationCache,translationUsage});
 let meetings=null;const mc=join(dirname(cfg.identity),'meetings-private.json');
 try{const ms=await stat(mc);if(!ms.isFile()||(ms.mode&0o077))throw Error('Private meetings configuration required');const opts=JSON.parse(await readFile(mc,'utf8'));if(opts.egress!==false||opts.maxParticipants!==12)throw Error('Meeting pilot must disable recording and cap media participants');let recordingReader=null;
 if(typeof cfg.recordingArchive==='string'&&typeof cfg.recordingMount==='string')try{recordingReader=await createRecordingReader({nasRoot:cfg.recordingArchive,mountRoot:cfg.recordingMount})}catch{console.warn('Recording archive reader unavailable; messaging remains active')}
 meetings=createPostgresMeetings(pool,{media:createLiveKitMedia(opts),recordingReader,createGroupInTransaction:core.createMeetingGroupInTransaction});}catch(e){if(e.code!=='ENOENT')throw e;}
 // Owner superseded the sample SQLite pilot. Never activate it in runtime.
 if(cfg.tasksSample!==undefined)throw Error('Sample Tasks pilot retired; native PostgreSQL Tasks release is pending');
 if(cfg.nativeTasks!==undefined&&typeof cfg.nativeTasks!=='boolean')throw Error('Invalid native Tasks enablement');
 if(cfg.tasksRecurrence!==undefined&&typeof cfg.tasksRecurrence!=='boolean')throw Error('Invalid recurrence enablement');
 if(cfg.nativeTasks===true&&cfg.domainAdmin!==true)throw Error('Native Tasks require domain administration');
 let ai=null,nativeOidc=null,desktopRelease=null;
 if(cfg.nativeTasks===true&&cfg.taskAI?.enabled===true)try{ai=await createDoulAI({config:cfg.taskAI,pool})}catch{console.warn('Approved Tasks AI configuration unavailable; manual Tasks remain active')}
 if(cfg.doulSso?.enabled===true)try{
  const opt=cfg.doulSso;
  oidcRegistry=openNativeOidcRegistry({path:opt.registryPath,issuer:opt.issuer});
  nativeOidc=createNativeOidcProvider({...opt,registry:oidcRegistry});
 }catch{oidcRegistry?.close();oidcRegistry=null;console.warn('Native DOUL SSO unavailable; existing authentication retained')}
 if(cfg.desktopRelease?.enabled===true)try{
  const opt=cfg.desktopRelease;
  desktopRelease=await openDesktopRelease({root:opt.root,publicKey:opt.publicKey,minSequence:opt.minSequence});
 }catch{console.warn('Desktop release unavailable; DICE remains active')}
 let integrated=null,feedbackEncryption=null;
 if(cfg.phase2===true){
  if(cfg.nativeTasks!==true||cfg.domainAdmin!==true||cfg.projectLinks!==true)throw Error('Phase 2 requires common native project host');
  if(typeof cfg.phase2AttachmentKeyFile!=='string')throw Error('Private Phase 2 attachment key required');
  const ks=await stat(cfg.phase2AttachmentKeyFile);if(!ks.isFile()||(ks.mode&0o077))throw Error('Private Phase 2 attachment key required');
  const key=await readFile(cfg.phase2AttachmentKeyFile);if(key.length!==32)throw Error('Invalid attachment key');
  if(cfg.feedback?.enabled===true)feedbackEncryption=deriveFeedbackEncryption(key);
  integrated=createPhase2Runtime(pool,{attachmentCipher:createAttachmentCipher({activeKeyId:'phase2-web-key-v1',resolveKey:async id=>id==='phase2-web-key-v1'?Buffer.from(key):null}),internalOfficeEnabled:internalOfficeMailUat,executionContextMode:projectDecisionExecutionContextMode});
 }
 const projectMeetingLinks=projectMeetingLinksMode==='native_typed'?createExecutionMeetingLinks(pool):null;
 const nativeTasks=cfg.nativeTasks===true?createPostgresTasks(pool,{recurrenceScheduler:cfg.tasksRecurrence===true,draftProvider:ai?.provider??null,aiStatus:ai?.status??null,projectLinks:cfg.projectLinks===true,...(integrated?{projectAdapters:{...integrated.projectAdapters,...(projectMeetingLinks?{meetings:projectMeetingLinks}:{})}}:{})}):null;
 const phase2=integrated?integrated.mount(nativeTasks):null;
 // Opt-in only; no live activation, automatic schema creation or migration.
 let feedbackHost=null;
 if(cfg.feedback?.enabled===true){
  if(!phase2||cfg.domainAdmin!==true)throw Error('Feedback requires authenticated native host');
  if(cfg.feedback.retentionApproved!==true)throw Error('Feedback retention policy approval required');
  feedbackHost=createPostgresFeedbackHost(pool,{verifyImage:await createImageDecodeVerifier(cfg.feedback.decoderPath),encryption:feedbackEncryption,automation:cfg.feedback.automation});
  if(!await feedbackHost.ready())throw Error('Feedback schema not ready')
 }

 let projectExecution=null;if(cfg.projectExecution===true){if(!phase2||!nativeTasks?.projects)throw Error('Project execution requires Phase 2 and native project registry');projectExecution=createProjectExecutionHost(pool,{financeMode:cfg.projectFinanceMode??'off',workforceMode:cfg.projectWorkforceMode??'off',managementMode:cfg.projectManagementMode??'off',masterMode:cfg.projectMasterMode??'off',intakeMode:cfg.projectIntakeMode??'off',meetingLinksMode:projectMeetingLinksMode,...(projectMeetingLinks?{meetingLinks:projectMeetingLinks}:{})});if(!await projectExecution.ready())throw Error('Project execution migration not ready')}
 let documentService=null;
 // No auto-DDL, live activation or implied retention approval. Prototype
 // limits and private-only document scope require a separate release decision.
 if(cfg.documents?.enabled===true){
  if(cfg.documents.retentionApproved!==true||cfg.nativeTasks!==true||cfg.domainAdmin!==true)throw Error('Approved document retention and native project host required');
  documentService=createDocumentRepository(pool);
  if(!await documentService.ready())throw Error('Document migration not ready')
 }

 if(nativeTasks&&!await nativeTasks.ready())throw Error('Native Tasks migration not ready');
 const ready=(await pool.query("SELECT to_regclass('dice_governance') IS NOT NULL AS ready")).rows[0].ready;
 svc=createDice({...webReleaseOptions,workplaceTestConfig:cfg.workplaceTest,messageWindowTest,releaseVersion:phase2?'0.9.14':ready?(nativeTasks?'0.0.29':'0.0.26'):null,phase2,projectExecution,nativeTasks,feedbackHost,documentService,nativeOidc,desktopRelease,meetingService:meetings,database:cfg.identity,mode:'pilot',port:cfg.port,uiVersion:'v024',postgresCore:core,postgresWebFixture:true,postgresPasswordIdentity:true,postgresDomainAdmin:cfg.domainAdmin===true,...(attendancePilot?{attendancePilot,attendancePool:pool}:{})});
 const base=await svc.start();
 console.log(JSON.stringify({status:'ready',base,mode:'existing-password-pilot',backend:'postgres',identity:'local-password-verifier'}));
 for(const s of ['SIGINT','SIGTERM'])process.once(s,async()=>{await stop();process.exit(0)});
}catch(e){console.error('DICE password pilot startup failed: '+(e.code||e.message));await stop();process.exitCode=1}
