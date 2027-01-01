import http from 'node:http';
import {loadDesktopUiRoutes} from './desktop-ui-routes.mjs';
import {createWebUiCache,openConfiguredWebUiCache} from './web-ui-cache.mjs';
import {mobilePreviewAsset,mobilePreviewDocument} from './mobile-preview.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import {createIdentity} from './identity.mjs';
import {renderLegacyPasswordUi} from './password-policy.mjs';
import {createOidcPreviewRoutes} from './task-integration/oidc-preview-routes.mjs';
import {createNativeOidcRoutes} from './task-integration/native-oidc-routes.mjs';
import {nativeTasksRoute} from './tasks/native-routes.mjs';
import {projectRoute} from './projects/routes.mjs';
import {documentRoute} from './documents/routes.mjs';
import {attendancePrefix,createAttendance} from './attendance/service.mjs';
import {createPostgresAttendance} from './attendance/postgres.mjs';
import {createTestLeave,isLeavePath,parseWorkplaceTestConfig,workplaceIngress,workplaceOriginAllowed} from './workplace-test.mjs';
import {attendancePilotConfig} from './attendance/pilot-config.mjs';
import {createAdmin} from './admin.mjs';
import {createGroupManagement} from './group-management.mjs';
import {createRooms} from './rooms.mjs';
import {createUiQueries} from './ui-queries.mjs';
import {createSocial} from './social.mjs';
import {createThreads} from './threads.mjs';
import {createAttachments} from './attachments.mjs';
import {initializeAttachmentInventory} from './attachment-integrity.mjs';
import {createMessageActions} from './message-actions.mjs';
import {createPersonalWorkspace} from './personal-workspace.mjs';
import {createMessageFormat} from './message-format.mjs';
import {createUpdates} from './updates.mjs';
import {createSchedules} from './scheduled.mjs';
import {createWorkspaceSync} from './workspace-sync.mjs';
import {defaultChatListPreferences} from './postgres-workspace.mjs';
import {createCoreRoutes} from './postgres-core-routes.mjs';
import {createActivity} from './activity.mjs';
import {createProfiles,maxAvatarBytes} from './profiles.mjs';
import {createStarredContacts} from './starred-contacts.mjs';
import {createTextPreview} from './text-preview.mjs';
import {createTranslation,localTranslationProvider} from './translation.mjs';
import {createEvents} from './events.mjs';
import {createMessageState,messageFields,messageJoins,projectReplyQuote} from './message-state.mjs';
import {createSqliteMessageWindow} from './message-window.mjs';
import {createSqliteMessageGallery} from './message-gallery.mjs';
import { readFileSync, mkdirSync, createReadStream, constants as fsConstants } from 'node:fs';
import {pipeline} from 'node:stream/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../apps/web/index-v014.html', import.meta.url));
const assets=new Map(['shell.css','conversation.css','panels.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','init.js'].map(name=>['/ui/'+name,{path:fileURLToPath(new URL('../apps/web/ui/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'}]));
for(const name of ['shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v007/'+name,{path:fileURLToPath(new URL('../apps/web/v007/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v008/'+name,{path:fileURLToPath(new URL('../apps/web/v008/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v009/'+name,{path:fileURLToPath(new URL('../apps/web/v009/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['workspace.css','workspace-ui.js','format-ui.js','updates-ui.js','actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v010/'+name,{path:fileURLToPath(new URL('../apps/web/v010/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['management.css','mention-ui.js','group-ui.js','workspace.css','workspace-ui.js','format-ui.js','updates-ui.js','actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v011/'+name,{path:fileURLToPath(new URL('../apps/web/v011/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['increment.css','translation-ui.js','media-ui.js','draft-ui.js','management.css','mention-ui.js','group-ui.js','workspace.css','workspace-ui.js','format-ui.js','updates-ui.js','actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v012/'+name,{path:fileURLToPath(new URL('../apps/web/v012/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['increment.css','translation-ui.js','media-ui.js','draft-ui.js','management.css','mention-ui.js','group-ui.js','workspace.css','workspace-ui.js','format-ui.js','updates-ui.js','actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v013/'+name,{path:fileURLToPath(new URL('../apps/web/v013/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['increment.css','translation-ui.js','media-ui.js','draft-ui.js','management.css','mention-ui.js','group-ui.js','workspace.css','workspace-ui.js','format-ui.js','updates-ui.js','actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v014/'+name,{path:fileURLToPath(new URL('../apps/web/v014/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['file-card.css','parity.css','increment.css','translation-ui.js','media-ui.js','draft-ui.js','management.css','mention-ui.js','group-ui.js','workspace.css','workspace-ui.js','format-ui.js','updates-ui.js','actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v015/'+name,{path:fileURLToPath(new URL('../apps/web/v015/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['v016.css','schedule-ui.js','sync-workspace-ui.js','activity-ui.js','room-translation-ui.js','text-preview-ui.js','file-card.css','parity.css','increment.css','translation-ui.js','media-ui.js','draft-ui.js','management.css','mention-ui.js','group-ui.js','workspace.css','workspace-ui.js','format-ui.js','updates-ui.js','actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v016/'+name,{path:fileURLToPath(new URL('../apps/web/v016/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['v017.css','composer-menu.js','v016.css','schedule-ui.js','sync-workspace-ui.js','activity-ui.js','room-translation-ui.js','text-preview-ui.js','file-card.css','parity.css','increment.css','translation-ui.js','media-ui.js','draft-ui.js','management.css','mention-ui.js','group-ui.js','workspace.css','workspace-ui.js','format-ui.js','updates-ui.js','actions.css','actions-ui.js','workflow.css','workflow.js','shell.css','conversation.css','panels.css','social.css','i18n.js','icons.js','shell.js','timeline.js','panels.js','core.js','social.js','thread-ui.js','file-ui.js','init.js'])assets.set('/ui/v017/'+name,{path:fileURLToPath(new URL('../apps/web/v017/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
const sharedDesktopUi=loadDesktopUiRoutes();
for(const asset of sharedDesktopUi.routes)if(asset.capability==='base'&&asset.route!=='/')assets.set(asset.route,{path:asset.path,mime:asset.mime});
for(const name of ['admin.css','admin.js'])assets.set('/admin-assets/'+name,{path:fileURLToPath(new URL('../apps/admin/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['admin.css','admin.js'])assets.set('/admin-assets/v012/'+name,{path:fileURLToPath(new URL('../apps/admin/v012/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
for(const name of ['admin.css','admin.js'])assets.set('/admin-assets/v016/'+name,{path:fileURLToPath(new URL('../apps/admin/v016/'+name,import.meta.url)),mime:name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
const fail = (status, message) => Object.assign(new Error(message), {status});

export function createDice({database, port=0, mode='fixture',translationProvider=null,postgresWorkspace=null,postgresCore=null,postgresWebFixture=false,postgresPasswordIdentity=false,postgresDomainAdmin=false,meetingService=null,taskPreview=null,nativeTasks=null,phase2=null,projectExecution=null,feedbackHost=null,documentService=null,oidcPreview=null,oidcRegistry=null,nativeOidc=null,desktopRelease=null,releaseVersion=null,mobilePreview=false,attendanceFixture=null,attendancePilot,attendancePool=null,workplaceTestConfig,primaryWorkplaceTest=false,messageWindowTest=false,standardWebCache=false,standardWebRetained=[],standardWebGeneration=1,standardWebRelease=null,uiVersion=mode==='fixture'?'v024':'v014'}={}) {
  if(!['v014','v015','v016','v017','v018','v019','v020','v021','v022','v023','v024'].includes(uiVersion)||mode==='pilot'&&!['v014','v019','v020','v021','v022','v023','v024'].includes(uiVersion))throw Error('Invalid preview UI version');
  if(mobilePreview){
    // The password pilot mode is also used by the isolated PostgreSQL Tasks test.
    const fixture=mode==='fixture'&&mobilePreview===true;
    const postgresFixture=mode==='pilot'&&mobilePreview==='postgres-fixture'&&postgresCore&&postgresWebFixture&&postgresPasswordIdentity;
    if(uiVersion!=='v024'||!(fixture||postgresFixture)||postgresCore&&!postgresWebFixture||oidcPreview||nativeOidc||desktopRelease)throw Error('Android preview requires an isolated v024 fixture');
  }
  const extendedProfiles=['v021','v022','v023','v024'].includes(uiVersion);
  const syncChatList=['v019','v020','v021','v022','v023','v024'].includes(uiVersion);
  const fixturePasswords=mode==='fixture'&&['v020','v021','v022','v023','v024'].includes(uiVersion);
  const selectedWeb=uiVersion==='v014'?web:(syncChatList||uiVersion==='v018')?sharedDesktopUi.resolve('/').path:fileURLToPath(new URL('../apps/web/index-'+uiVersion+'.html',import.meta.url));
  // Legacy and disposable fixtures retain their existing defaults.
  const sqliteCacheFixture=standardWebCache===true&&mode==='fixture'&&!postgresCore&&!postgresWorkspace;
  // The existing disposable PG harness has a separate test mode.
  const pgCacheFixture=standardWebCache==='postgres-fixture'&&mode==='pilot'&&
    postgresCore&&postgresWebFixture&&postgresPasswordIdentity&&postgresDomainAdmin&&nativeTasks&&phase2&&
    !desktopRelease&&!nativeOidc&&!oidcPreview&&!postgresWorkspace;
  // This path is intentionally opt-in from private, operator-supplied
  // deployment configuration only. Release gates are checked by operators;
  // the static identity checks below are not publisher authentication.
  const configuredCache=standardWebCache==='configured-release'&&mode==='pilot'&&
    postgresCore&&postgresWebFixture&&postgresPasswordIdentity&&postgresDomainAdmin&&nativeTasks&&phase2&&
    uiVersion==='v024'&&!oidcPreview&&!postgresWorkspace;
  if(messageWindowTest!==false&&(messageWindowTest!==true||!configuredCache||!workplaceTestConfig||!attendancePilot||mobilePreview))
    throw Error('Bounded messages require the configured dedicated test host');
  if(standardWebCache!==false&&(!(sqliteCacheFixture||pgCacheFixture||configuredCache)||mobilePreview||!(syncChatList||uiVersion==='v018')))
    throw Error('Standard web cache evaluation requires an isolated shared-shell fixture or configured release');
  if(!Array.isArray(standardWebRetained)||!standardWebCache&&(standardWebRetained.length||standardWebGeneration!==1)||
     configuredCache&&(standardWebRelease===null||standardWebRetained.length||standardWebGeneration!==1)||
     !configuredCache&&standardWebRelease!==null)throw Error('Invalid web release/cache options');
  if(releaseVersion!==null&&(typeof releaseVersion!=='string'||!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(releaseVersion)))throw Error('Invalid release version');
  const release=releaseVersion??(meetingService?'0.0.25':uiVersion==='v024'?'0.0.24':uiVersion==='v023'?'0.0.23':uiVersion==='v022'?'0.0.22':extendedProfiles?'0.0.21':uiVersion==='v020'?'0.0.20':uiVersion==='v019'?'0.0.19':uiVersion==='v018'?'0.0.18':uiVersion==='v017'?'0.0.17':uiVersion==='v016'?'0.0.16':uiVersion==='v015'?'0.0.15':'0.0.14');
  const cacheOptions={serverVersion:release,capabilities:{phase2:!!phase2,projectExecution:!!projectExecution}};
  const webCache=configuredCache?openConfiguredWebUiCache(sharedDesktopUi,standardWebRelease,cacheOptions):
    standardWebCache?createWebUiCache(sharedDesktopUi,{...cacheOptions,retained:standardWebRetained,generation:standardWebGeneration}):null;
  if(!['fixture','pilot'].includes(mode))throw new Error('Invalid mode');
  const sqliteAttendanceFixture=mode==='fixture'&&!postgresCore&&!postgresWorkspace;
  const attendanceConfig=attendancePilotConfig(attendancePilot);
  if(attendanceConfig&&(mode!=='pilot'||uiVersion!=='v024'||!postgresCore||!postgresWebFixture||
    !postgresPasswordIdentity||!postgresDomainAdmin||typeof attendancePool?.query!=='function'||
    typeof attendancePool?.connect!=='function')){
    throw Error('Attendance requires the authenticated PostgreSQL pilot');
  }
  const attendanceOrigin=attendanceConfig?.publicOrigin;
  if(workplaceTestConfig!==undefined&&(!attendanceConfig||port!==18826))
    throw Error('Workplace test requires the configured Attendance pilot');
  const workplaceTest=workplaceTestConfig===undefined?null:parseWorkplaceTestConfig(workplaceTestConfig);
  if(primaryWorkplaceTest!==false&&(primaryWorkplaceTest!==true||!workplaceTest||port!==18826||
      !/^https:\/\/[a-z0-9.-]+:10007$/.test(attendanceOrigin??'')||
      !postgresCore||!postgresPasswordIdentity||!postgresDomainAdmin||!postgresWebFixture))
    throw Error('Primary Workplace test requires the dedicated authenticated test host');
  if(attendanceFixture!==null&&(!sqliteAttendanceFixture||uiVersion!=='v024'||
    nativeOidc||oidcPreview||desktopRelease||taskPreview||typeof attendanceFixture!=='object'||Array.isArray(attendanceFixture))){
    throw Error('Attendance requires an isolated SQLite fixture');
  }
  if(taskPreview&&(mode!=='fixture'||postgresCore||postgresWorkspace||!['v018','v019','v020','v021','v022','v023','v024'].includes(uiVersion)))throw Error('Tasks preview is isolated SQLite fixture only');
  if(phase2&&(!nativeTasks||mode!=='pilot'||!postgresCore||!postgresPasswordIdentity||!postgresDomainAdmin||uiVersion!=='v024'||typeof phase2.handle!=='function'||typeof phase2.ready!=='function'))throw Error('Phase 2 requires authenticated PostgreSQL native host');
  if(feedbackHost&&(!postgresCore||!postgresWebFixture||uiVersion!=='v024'||typeof feedbackHost.handle!=='function'||typeof feedbackHost.ready!=='function'||mode==='pilot'&&(!postgresPasswordIdentity||!postgresDomainAdmin)))throw Error('Feedback requires authenticated PostgreSQL host');
  if(projectExecution&&(!phase2||!nativeTasks?.projects||typeof projectExecution.handle!=='function'||typeof projectExecution.ready!=='function'))throw Error('Project execution requires native project host');
  if(documentService&&(mode!=='pilot'||!postgresCore||!postgresPasswordIdentity||!postgresDomainAdmin||!nativeTasks||uiVersion!=='v024'||typeof documentService.list!=='function'))throw Error('Documents require authenticated native project host');
  if(nativeTasks&&(mode!=='pilot'||!postgresCore||!postgresPasswordIdentity||!postgresDomainAdmin||taskPreview||uiVersion!=='v024'))throw Error('Native Tasks require authenticated PostgreSQL pilot');
  if(nativeOidc&&(mode!=='pilot'||!postgresCore||!postgresPasswordIdentity||!postgresDomainAdmin||uiVersion!=='v024'||oidcPreview||!nativeOidc.registry))throw Error('Native OIDC requires authenticated PostgreSQL pilot');
  if(desktopRelease&&(mode!=='pilot'||!postgresPasswordIdentity||typeof desktopRelease.metadata!=='function'))throw Error('Desktop release requires authenticated pilot');
  if(oidcPreview&&(mode!=='fixture'||postgresCore||postgresWorkspace||typeof oidcPreview!=='function'||!['v018','v019','v020','v021','v022','v023','v024'].includes(uiVersion)))throw Error('OIDC preview is isolated fixture only');
  // A separate authenticated, single-organization migration mode uses the
  // established password verifier against a dedicated identity-only SQLite DB.
  // It never enables fixture login on imported employee data.
  if(postgresPasswordIdentity&&(!postgresCore||mode!=='pilot'||postgresWorkspace||!postgresWebFixture))throw Error('Invalid authenticated PostgreSQL mode');
  if((postgresWorkspace||postgresCore)&&mode!=='fixture'&&!postgresPasswordIdentity)throw Error('Partial PostgreSQL backend is fixture-only');
  if(postgresWorkspace&&postgresCore)throw Error('Choose one PostgreSQL fixture mode');
  if(postgresDomainAdmin&&!postgresCore)throw Error('PostgreSQL domain admin requires core');
  if(meetingService&&(!postgresCore||!postgresWebFixture||uiVersion!=='v024'))throw Error('Meeting preview requires the PostgreSQL v024 web core');
  let meetingCsp='';
  if(meetingService){const origins=meetingService.browserOrigins??[meetingService.browserOrigin];if(!Array.isArray(origins)||origins.length<1||origins.length>2||!origins.includes(meetingService.browserOrigin))throw Error('Invalid media origins');for(const value of origins){const origin=new URL(value);if(!['ws:','wss:'].includes(origin.protocol)||origin.origin!==value||((mobilePreview||origin.protocol==='ws:')&&!['127.0.0.1','localhost','[::1]'].includes(origin.hostname)))throw Error('Invalid media origin');meetingCsp+=' '+origin.origin+' '+origin.origin.replace(/^ws/,'http');}}
  const coreRoutes=postgresCore?createCoreRoutes(postgresCore,{adminEnabled:postgresDomainAdmin,sessionAdmin:postgresPasswordIdentity}):null;
  if (!database) throw new Error('Database path required');
  mkdirSync(dirname(database), {recursive:true,mode:0o700});
  const db = new DatabaseSync(database);
  const schemaVersion=db.prepare('PRAGMA user_version').get().user_version;
  if(schemaVersion>16){db.close();throw new Error('Database schema is newer than this dice build');}
  const hasMeta=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='dice_meta'").get();
  const knownMode=hasMeta?db.prepare("SELECT value FROM dice_meta WHERE key='mode'").get()?.value:null;
  if(postgresPasswordIdentity&&(!hasMeta||db.prepare("SELECT value FROM dice_meta WHERE key='identity_only'").get()?.value!=='1'||!knownMode||knownMode!=='pilot')){db.close();throw Error('Authenticated PG requires a migrated identity-only database');}
  if((knownMode&&knownMode!==mode)||(!knownMode&&schemaVersion>0&&mode!=='fixture')){db.close();throw new Error('Database mode mismatch');}
  db.exec('CREATE TABLE IF NOT EXISTS dice_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL)');
  db.prepare("INSERT OR IGNORE INTO dice_meta VALUES('mode',?)").run(mode);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS members(room_id TEXT REFERENCES rooms(id), user_id TEXT REFERENCES users(id), PRIMARY KEY(room_id,user_id));
    CREATE TABLE IF NOT EXISTS messages(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, room_id TEXT NOT NULL REFERENCES rooms(id), sender_id TEXT NOT NULL REFERENCES users(id), client_id TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(sender_id,client_id));
    CREATE INDEX IF NOT EXISTS messages_room_seq ON messages(room_id,seq);
    CREATE TABLE IF NOT EXISTS room_reads(room_id TEXT NOT NULL, user_id TEXT NOT NULL, last_seq INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(room_id,user_id), FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id));
  `);
  if(mode==='fixture')db.exec(`
    INSERT OR IGNORE INTO users(id,name) VALUES ('minh','Minh'),('jiwon','Jiwon');
    INSERT OR IGNORE INTO rooms(id,name) VALUES ('general','General'),('private-minh','Minh test room');
    INSERT OR IGNORE INTO members(room_id,user_id) VALUES ('general','minh'),('general','jiwon'),('private-minh','minh');
  `);
  // Version 2 is an additive migration; keep the old fixture database usable.
  if (!db.prepare('PRAGMA table_info(messages)').all().some(x=>x.name==='reply_to')) {
    db.exec('ALTER TABLE messages ADD COLUMN reply_to TEXT REFERENCES messages(id)');
  }
  if(oidcRegistry&&(!oidcPreview||mode!=='fixture'))throw Error('OIDC registry requires isolated preview');
  const identity=createIdentity(db,mode,{fixturePasswords,oidcRegistry,nativeOidcRegistry:nativeOidc?.registry});
  const nativeOidcRoutes=nativeOidc?createNativeOidcRoutes({provider:nativeOidc,issue:async proof=>{await postgresCore.authorize(proof.diceId);const person=await postgresCore.profile(proof.diceId);const result=identity.issueNativeOidc(proof);return {...result,user:{id:person.id,name:person.name}}}}):null;
  const oidcRoutes=oidcPreview?createOidcPreviewRoutes({factory:oidcPreview,issue:identity.issueOidcFixture}):null;
  const hasPasswordUsers=db.prepare('SELECT 1 FROM credentials WHERE enabled=1 LIMIT 1');
  const admin=createAdmin(db,mode);
  let attendance=null;
  if(attendanceFixture){
    try{attendance=createAttendance(db,attendanceFixture)}catch(error){db.close();throw error}
  }
  const attendanceHost=attendanceConfig?createPostgresAttendance({pool:attendancePool,pilot:attendanceConfig,
    authenticate:authenticateAttendance,recheck:recheckAttendance}):null;
  const rooms=createRooms(db,mode,{fixturePasswords});
  const starredContacts=createStarredContacts(db,rooms);
  const profiles=createProfiles(db,rooms);
  const groups=createGroupManagement(db,rooms,mode);
  const state=createMessageState(db);
  const events=createEvents(db);
  const social=createSocial(db,rooms);
  const attachments=createAttachments(db,rooms,social);
  const threads=createThreads(db,rooms,social,({id,room,user,root,text,createdAt})=>{
   groups.assertShare(room);
   // Same logical reply ID, distinct internal main-message operation ID.
   db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at,reply_to) VALUES(?,?,?,?,?,?,?)').run(id,room,user,randomUUID(),text,createdAt,root);
   attachments.insertList(id,[]);
  });
  const formats=createMessageFormat(db);
  const actions=createMessageActions(db,rooms,social,state,attachments,formats);
  const personal=createPersonalWorkspace(db,rooms,social);
  const updates=createUpdates(db);
  const translation=createTranslation({provider:translationProvider,rooms,social,state});
  const project=(m,id)=>{
    const out=projectReplyQuote(social.project(m,id));
    return {...out,mention_spans:out.hidden||out.recalled?[]:social.visibleSpans(m.id,out.text),format:out.hidden||out.recalled?[]:formats.visible(m),attachments:out.hidden||out.recalled?[]:attachments.list(m.id),forwarded:out.hidden||out.recalled?null:actions.forwarded(m.id),attachment:out.hidden||out.recalled?null:attachments.metadata(m.id),mentions:out.hidden||out.recalled?[]:social.visibleMentions(m.id,out.text)};
  };
  const queries=createUiQueries(db,rooms,project);
  const workspace=createWorkspaceSync(db,rooms,social,state,formats,project);
  const schedules=createSchedules(db,rooms,updates);
  const activity=createActivity(db,rooms,state,project,updates);
  const textPreview=createTextPreview(db,social);
  // Additive isolated schema candidate. Tokens distinguish each membership lifetime.
  if(schemaVersion<16){
   db.exec('BEGIN IMMEDIATE');
   try{
    initializeAttachmentInventory(db,true,{ownTransaction:false});
    db.exec(`CREATE TABLE member_epochs(room_id TEXT NOT NULL,user_id TEXT NOT NULL,epoch TEXT NOT NULL,PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id) ON DELETE CASCADE);
    INSERT INTO member_epochs SELECT room_id,user_id,lower(hex(randomblob(16))) FROM members;
    CREATE TRIGGER member_epoch_created AFTER INSERT ON members BEGIN INSERT INTO member_epochs VALUES(NEW.room_id,NEW.user_id,lower(hex(randomblob(16)))); END;
    PRAGMA user_version=16;`);
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');db.close();throw e}
  }else{
   try{
    initializeAttachmentInventory(db,false);
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='member_epochs'").get()||
       !db.prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='member_epoch_created'").get()||
       db.prepare('SELECT 1 FROM members m LEFT JOIN member_epochs e ON e.room_id=m.room_id AND e.user_id=m.user_id WHERE e.epoch IS NULL LIMIT 1').get())throw Error('Membership epochs missing');
   }catch(e){db.close();throw e}
  }
  const member=rooms.member;
  const messageWindow=createSqliteMessageWindow({db,rooms,project});
  const messageGallery=createSqliteMessageGallery({db,rooms});
  const row = (sender,client) => db.prepare('SELECT * FROM messages WHERE sender_id=? AND client_id=?').get(sender,client);
  function json(res,status,data){
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(JSON.stringify(data));
  }
  async function body(req,limit=16384){
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw fail(415,'JSON required');
    let length=0; const chunks=[];
    for await (const chunk of req){length+=chunk.length;if(length>limit) throw fail(413,'Too large');chunks.push(chunk);}
    let result;try{result=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw fail(400,'Invalid JSON');}
    if(!result || typeof result!=='object'||Array.isArray(result))throw fail(400,'Invalid object');
    if(req.diceUser){
      await enforcePilotSession(req);
      if(identity.user(req)!==req.diceUser)throw fail(401,'Login required');
      const r=new URL(req.url,'http://localhost').pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\//);
      if(r&&!coreRoutes&&!rooms.member(r[1],req.diceUser))throw fail(403,'Not a room member');
    }
    return result;
  }
  function transaction(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  async function enforcePilotSession(req){
   if(!postgresPasswordIdentity||!postgresDomainAdmin)return;
   const s=identity.sessionInfo(req),seconds=await postgresCore.domainAdmin.sessionSeconds();
   const deadline=(s.issued_at??s.expires_at-86400000)+seconds*1000;
   if(Date.now()>=deadline){identity.logout(req);throw fail(401,'Session expired by organization policy')}
   return Math.min(s.expires_at,deadline);
  }
  function recheckAttendance(req,expectedId){
    const id=identity.user(req);
    if(id!==expectedId)throw fail(401,'Login required');
    if(req.method==='POST'&&req.headers['x-attendance-account']!==id)throw fail(403,'forbidden');
  }
  async function authenticateAttendance(req){
    const id=identity.user(req);
    recheckAttendance(req,id);
    const expiresAt=await enforcePilotSession(req);
    await postgresCore.authorize(id);
    recheckAttendance(req,id);
    return {id,expiresAt};
  }
  function sendAttendance(res,result){
    if(result.csv!==undefined){
      res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Cache-Control':'no-store',
        'Content-Disposition':'attachment; filename="attendance-review-'+result.date+'.csv"','X-Content-Type-Options':'nosniff'});
      res.end(result.csv);return;
    }
    json(res,200,result);
  }
  let inviteWindow=0,inviteAttempts=0,inviteBusy=0;
  const feedbackUploads=new Map();let feedbackUploadCount=0;
  const testLeave=workplaceTest?createTestLeave({config:workplaceTest,identity,enforcePilotSession,
    authorize:id=>postgresCore.authorize(id)}):null;
  const server=http.createServer(async(req,res)=>{
    try {
      const actual=server.address().port;
      const allowed=['127.0.0.1:'+actual,'localhost:'+actual];
      if(!allowed.includes(req.headers.host))throw fail(403,'Local development only');
      const url=new URL(req.url,'http://127.0.0.1:'+actual);
      const method=req.method;
      const workplaceAsset=url.pathname==='/workplace'||url.pathname.startsWith('/workplace/');
      const attendanceApi=url.pathname===attendancePrefix||url.pathname.startsWith(attendancePrefix+'/');
      const ingress=workplaceIngress(req,{attendanceOrigin,testConfig:workplaceTest,port:actual,primaryTest:primaryWorkplaceTest});
      const leaveIngress=ingress?.test===true||ingress?.primaryLeave===true;
      const leaveRoute=isLeavePath(url.pathname);
      const workplaceOriginRoute=workplaceAsset||attendanceApi||leaveRoute||url.pathname==='/api/me'||
        url.pathname==='/api/auth/login'||url.pathname==='/api/auth/logout';
      if(req.headers.origin&&!allowed.map(x=>'http://'+x).includes(req.headers.origin)&&
        !(workplaceOriginRoute&&workplaceOriginAllowed(req,ingress)))throw fail(403,'Cross-origin denied');
      if(ingress?.test&&workplaceOriginRoute&&!workplaceOriginAllowed(req,ingress,method!=='GET'&&method!=='HEAD'))
        throw fail(403,'Workplace requires the matching HTTPS origin');
      if(leaveRoute){
        if(!testLeave||!leaveIngress)throw fail(404,'Not found');
        if(!workplaceOriginAllowed(req,ingress,method!=='GET'&&method!=='HEAD'))throw fail(403,'Workplace requires the matching HTTPS origin');
        if(!['GET','POST'].includes(method))throw fail(405,'Method not allowed');
        await testLeave.handle(req,res,url,ingress);return;
      }
      if(attendanceHost&&(workplaceAsset||attendanceApi)){
        if(!workplaceOriginAllowed(req,ingress,method!=='GET'))throw fail(403,'Attendance requires the configured HTTPS origin');
        if(attendanceApi){
          if(!['GET','POST'].includes(method))throw fail(405,'Method not allowed');
          sendAttendance(res,await attendanceHost.handle(req,{method,url,body:()=>body(req,8192)}));return;
        }
      }
      const testAttendanceShell=leaveIngress&&!url.search&&['/workplace','/workplace/','/workplace/index.html'].includes(url.pathname);
      if(webCache&&attendanceHost&&workplaceAsset&&method==='GET'&&!testAttendanceShell){
        const assetUrl=new URL(url);
        if(assetUrl.pathname==='/workplace'||assetUrl.pathname==='/workplace/'){
          assetUrl.pathname='/workplace/index.html';
          const entry=webCache.digest('/workplace/index.html');
          if(entry)assetUrl.search='?sha256='+entry;
        }
        if(webCache.serve(req,res,assetUrl,{phase2:!!phase2,projectExecution:!!projectExecution}))return;
      }
      if((sqliteAttendanceFixture||attendanceHost)&&workplaceAsset){
        const name=url.pathname.slice('/workplace/'.length);
        const asset=url.pathname==='/workplace'||url.pathname==='/workplace/'?'index.html':name;
        if(!(attendance||attendanceHost)||method!=='GET'||!['index.html','app.js','strings.js','queue.js','styles.css','worker.js'].includes(asset))throw fail(404,'Not found');
        const mime=asset.endsWith('.js')?'text/javascript':asset.endsWith('.css')?'text/css':'text/html';
        res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store',
          'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'geolocation=()',
          'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          ...(asset==='worker.js'?{'Service-Worker-Allowed':'/workplace'}:{})});
        const content=(testAttendanceShell&&webCache?.workplaceHtml())||
          readFileSync(new URL('../apps/web/attendance/'+asset,import.meta.url));
        res.end(testAttendanceShell?content.toString('utf8').replace('<div id="preferences">',
          '<a href="/workplace/leave">연차·휴가 (Leave)</a><div id="preferences">'):content);return;
      }
      if(sqliteAttendanceFixture&&attendanceApi){
        if(!attendance)throw fail(404,'Not found');
        const actor=identity.user(req);req.diceUser=actor;
        if(url.pathname===attendancePrefix+'/punch'&&method==='POST'&&req.headers['x-attendance-account']!==actor)throw fail(403,'forbidden');
        const result=attendance.handle(actor,method,url,method==='POST'?await body(req,8192):null);
        if(method==='GET'&&(url.pathname===attendancePrefix||url.pathname===attendancePrefix+'/today')){
          result.expiresAt=identity.sessionInfo(req).expires_at;
        }
        sendAttendance(res,result);return;
      }
      if(sqliteAttendanceFixture&&(url.pathname==='/api/workplace'||url.pathname.startsWith('/api/workplace/')))throw fail(404,'Not found');
      if(oidcRoutes&&await oidcRoutes({req,res,url,method,body,json}))return;
      if(nativeOidcRoutes&&await nativeOidcRoutes({req,res,url,method,body,json}))return;
      if(coreRoutes&&method==='GET'&&(url.pathname==='/admin'&&!postgresDomainAdmin||url.pathname==='/'&&!postgresWebFixture))throw fail(501,'PostgreSQL core fixture API only');
      if(method==='GET'&&url.pathname.startsWith('/ui/mobile/')){
        const asset=mobilePreview?mobilePreviewAsset(url.pathname):null;if(!asset)throw fail(404,'Not found');
        res.writeHead(200,{'Content-Type':asset.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(asset.content);return;
      }
      if(method==='GET'&&url.pathname==='/android'&&!mobilePreview)throw fail(404,'Not found');
      if((method==='GET'||webCache&&method==='HEAD'&&url.pathname==='/')&&(url.pathname==='/'||url.pathname==='/android')){
        let content=url.pathname==='/android'?Buffer.from(mobilePreviewDocument(readFileSync(selectedWeb,'utf8'))):webCache?webCache.html():readFileSync(selectedWeb);
        if(url.pathname==='/'&&leaveIngress){
          const htmlStr=content.toString('utf8');
          const navTarget='<button id="nav-workplace" class="hidden" type="button" data-ui-icon="workplace" data-ui-label="Workplace" data-ui-text="true">Workplace</button>';
          if(htmlStr.includes(navTarget)&&!htmlStr.includes('id="nav-leave-direct"')){
            const attendanceLink=ingress.test?'<a id="nav-attendance-direct" class="workplace-direct-link" href="/workplace">근태 (Attendance)</a>':'';
            const links=attendanceLink+'<a id="nav-leave-direct" class="workplace-direct-link" href="/workplace/leave">연차·휴가 (Leave)</a>';
            content=Buffer.from(htmlStr.replace(navTarget, navTarget+links), 'utf8');
          }
        }
        // Candidate shell uses registered external scripts and one import map.
        const scriptPolicy=webCache?"'self' "+webCache.importMapCspHash:"'self' 'unsafe-inline'";
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Length':content.length,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src "+scriptPolicy+"; style-src 'self' 'unsafe-inline'; connect-src 'self'"+meetingCsp+"; media-src 'self' blob:; img-src 'self' blob:; frame-ancestors 'none'"});res.end(method==='HEAD'?undefined:content);return;
      }
      if(method==='GET'&&['/join','/join.js'].includes(url.pathname)){
        if(!postgresPasswordIdentity||!postgresDomainAdmin)throw fail(404,'Not found');
        const script=url.pathname.endsWith('.js');
        res.writeHead(200,{'Content-Type':script?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});
        res.end(renderLegacyPasswordUi(readFileSync(fileURLToPath(new URL('../apps/admin/v016/'+(script?'join.js':'join.html'),import.meta.url)))));return;
      }
      if(method==='GET'&&url.pathname==='/admin'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; frame-ancestors 'none'"});res.end(renderLegacyPasswordUi(readFileSync(fileURLToPath(new URL('../apps/admin/'+(['v016','v017','v018','v019','v020','v021','v022','v023','v024'].includes(uiVersion)?'v016':'v012')+'/index.html',import.meta.url)))));return;
      }
      if(method==='GET'&&url.pathname==='/ui/v018/livekit-client.umd.js'&&meetingService){
        res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'});res.end(readFileSync(fileURLToPath(new URL('../node_modules/livekit-client/dist/livekit-client.umd.js',import.meta.url))));return;
      }
      if(webCache?.serve(req,res,url,{phase2:!!phase2,projectExecution:!!projectExecution}))return;
      if(webCache&&(url.pathname.startsWith('/ui/v018/')||url.pathname.startsWith('/ui/phase2/')))throw fail(404,'Not found');
      if(method==='GET'&&url.pathname.startsWith('/ui/v018/vendor/pdfjs-6.5.438/')){
        const asset=sharedDesktopUi.resolve(url.pathname);if(!asset)throw fail(404,'Not found');
        let content;try{content=readFileSync(asset.path)}catch(e){if(e.code==='ENOENT')throw fail(404,'Not found');throw e;}
        res.writeHead(200,{'Content-Type':asset.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(content);return;
      }
      if(method==='GET'&&url.pathname.startsWith('/ui/phase2/')){
        const asset=sharedDesktopUi.resolve(url.pathname,{phase2:!!phase2,projectExecution:!!projectExecution});
        if(!asset)throw fail(404,'Not found');
        let content;try{content=readFileSync(asset.path)}catch(e){if(e.code==='ENOENT')throw fail(404,'Not found');throw e;}
        res.writeHead(200,{'Content-Type':asset.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(content);return;
      }
      if(method==='GET'&&assets.has(url.pathname)){
        const asset=assets.get(url.pathname);let content;try{content=readFileSync(asset.path)}catch(e){if(e.code==='ENOENT')throw fail(404,'Not found');throw e;}
        res.writeHead(200,{'Content-Type':asset.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(url.pathname.startsWith('/admin-assets/')&&url.pathname.endsWith('/admin.js')?renderLegacyPasswordUi(content):content);return;
      }
      if(method==='GET'&&url.pathname==='/health'){
        if(coreRoutes){let ready=false;try{ready=await postgresCore.health()}catch{}json(res,ready?200:503,{service:'dice',mode:postgresPasswordIdentity?'loopback-postgres-password-pilot':'loopback-postgres-core-fixture',version:release,database:ready});return;}
        json(res,200,{service:'dice',mode:'loopback-'+mode,version:release,database:db.prepare('SELECT 1 AS ok').get().ok===1});return;
      }
      if(url.pathname==='/api/phase2/v1/feedback/automation'||url.pathname.startsWith('/api/phase2/v1/feedback/automation/')){
        if(!feedbackHost?.automationEnabled)throw fail(404,'Not found');
        if(!['GET','POST'].includes(method))throw fail(405,'Method not allowed');
        try{
          const result=await feedbackHost.handle({automation:true,method,url,body:()=>body(req,8192),liveVersion:release,
            authorization:req.headers.authorization,origin:req.headers.origin,idempotencyKey:req.headers['idempotency-key']});
          if(result?.raw===true){res.writeHead(result.status,result.headers);res.end(result.body);return}
          json(res,200,result);
        }catch(e){
          if(!e.status)throw e;
          json(res,e.status,{error:e.message,code:e.code??'INVALID_REQUEST'});
        }
        return;
      }
      if(method==='GET'&&url.pathname==='/api/info'){json(res,200,{mode,version:release,...(webCache?{ui_build:webCache.build,ui_generation:webCache.generation}:{}),chat_list_sync:syncChatList,...(messageWindowTest?{message_window_test:true}:{}),profile_directory:extendedProfiles,password_login:mode==='pilot'||fixturePasswords&&!!hasPasswordUsers.get(),...(phase2?{phase2:{...phase2.capabilities,feedback:!!feedbackHost}}:{}),...(feedbackHost?{feedback:true}:{}),...(attendance?{workplace_attendance:true}:{}),...(projectExecution?{project_execution:true,project_execution_capabilities:projectExecution.capabilities}:{}),...(meetingService?{meetings:true}:{}),...(taskPreview?{tasks_preview:true}:{}),...(nativeTasks?{tasks_native_api:true,tasks_native_drafts:nativeTasks.draftEnabled===true,...(nativeTasks.projects?{projects_contract:1}:{})}:{}),...(oidcPreview?{oidc_preview:true}:{}),...(nativeOidc?{doul_sso:true}:{}),...(desktopRelease?{desktop_release:true}:{}),...(documentService?{documents_v1:true}:{}),backend:coreRoutes?(postgresPasswordIdentity?'postgres-password-pilot':'postgres-core-fixture'):postgresWorkspace?'hybrid-workspace-fixture':'sqlite'});return;}
      if(method==='POST'&&url.pathname==='/api/dev/login'){
        json(res,200,identity.fixtureLogin(await body(req)));return;
      }
      if(method==='POST'&&url.pathname==='/api/auth/accept-invitation'){
        if(!postgresPasswordIdentity||!postgresDomainAdmin)throw fail(404,'Not found');
        const now=Date.now();if(now-inviteWindow>=60000){inviteWindow=now;inviteAttempts=0}
        if(inviteAttempts>=60||inviteBusy>=4)throw fail(429,'Try again later');
        inviteAttempts++;inviteBusy++;
        try{
          const data=await body(req,8192);
          const result=await postgresCore.domainAdmin.redeemInvitation(data,{stage:(account,operation)=>identity.stageInvitation(account,operation),activate:(id,operation)=>identity.activateInvitation(id,operation)});
          json(res,200,result);return
        }finally{inviteBusy--}
      }
      if(method==='POST'&&url.pathname==='/api/auth/login'){
        const result=await identity.login(await body(req));
        if(postgresPasswordIdentity){
          try{await postgresCore.authorize(result.user.id);const p=await postgresCore.profile(result.user.id);result.user={id:p.id,name:p.name}}
          catch(e){identity.logout({headers:{authorization:'Bearer '+result.token}});throw fail(401,'Invalid credentials')}
        }
        json(res,200,result);return;
      }
      if(method==='POST'&&['/api/auth/logout','/api/auth/logout-all'].includes(url.pathname)){
        json(res,200,identity.logout(req,url.pathname.endsWith('logout-all')));return;
      }
      const id=identity.user(req);req.diceUser=id;await enforcePilotSession(req);
      if(url.pathname==='/api/documents'||url.pathname.startsWith('/api/documents/')){
        if(!documentService)throw fail(404,'Not found');
        await postgresCore.authorize(id);
        const result=await documentRoute(documentService,{actor:id,method,url,body:()=>body(req,2900000)});
        if(identity.user(req)!==id)throw fail(401,'Login required');await postgresCore.authorize(id);
        json(res,200,result);return
      }
      if(url.pathname==='/api/phase2/v1/feedback'||url.pathname.startsWith('/api/phase2/v1/feedback/')){
        if(!feedbackHost)throw fail(404,'Not found');
        if(!['GET','POST','PATCH'].includes(method))throw fail(405,'Method not allowed');
        const upload=method==='POST'&&url.pathname==='/api/phase2/v1/feedback/attachments';
        if(method!=='GET'&&!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(req.headers['idempotency-key']||''))throw fail(400,'Operation ID required');
        await postgresCore.authorize(id);
        const verify=async()=>{if(identity.user(req)!==id)throw fail(401,'Login required')};
        // Only this bounded upload endpoint accepts a larger JSON envelope.
        if(upload&&(feedbackUploadCount>=4||(feedbackUploads.get(id)??0)>=2))throw fail(429,'Too many image uploads; retry');
        if(upload){feedbackUploadCount++;feedbackUploads.set(id,(feedbackUploads.get(id)??0)+1)}
        let result;
        try{result=await feedbackHost.handle({actor:id,method,url,body:()=>body(req,upload?14000000:262144),idempotencyKey:req.headers['idempotency-key'],verify})}
        finally{if(upload){feedbackUploadCount--;const n=(feedbackUploads.get(id)??1)-1;if(n)feedbackUploads.set(id,n);else feedbackUploads.delete(id)}}
        await verify();await postgresCore.authorize(id);
        if(result?.raw===true){res.writeHead(result.status??200,result.headers);res.end(result.body);return}
        if(result?.feedback_response===true){json(res,result.status,result.body);return}
        json(res,200,result);return;
      }
      if(url.pathname.startsWith('/api/phase2/v1/')){
        if(!phase2)throw fail(404,'Not found');
        await postgresCore.authorize(id);
        const result=await phase2.handle({actor:id,method,url,body:()=>body(req,262144),idempotencyKey:req.headers['idempotency-key']});
        if(identity.user(req)!==id)throw fail(401,'Login required');
        await postgresCore.authorize(id);json(res,200,result);return;
      }
      if(method==='GET'&&url.pathname==='/api/desktop/artifact'){
        if(!desktopRelease)throw fail(404,'Not found');await postgresCore.authorize(id);
        const a=await desktopRelease.artifact(url.searchParams.get('platform'));
        if(identity.user(req)!==id)throw fail(401,'Login required');await postgresCore.authorize(id);
        res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':a.size,'Content-Disposition':'attachment; filename="'+a.filename+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Content-SHA256':a.sha256});
        await pipeline(createReadStream(a.path,{flags:fsConstants.O_RDONLY|fsConstants.O_NOFOLLOW}),res).catch(()=>{res.destroy()});return
      }
      if(method==='GET'&&url.pathname==='/api/desktop/release'){
        if(!desktopRelease)throw fail(404,'Not found');await postgresCore.authorize(id);
        const data=desktopRelease.metadata({platform:url.searchParams.get('platform'),currentVersion:url.searchParams.get('version')});
        json(res,200,data);return
      }
      if((nativeTasks||feedbackHost||attendanceHost)&&method==='GET'&&url.pathname==='/api/me'){
        await postgresCore.authorize(id);const me=await postgresCore.domainAdmin.me(id,true);
        if(nativeTasks&&await nativeTasks.canManageProjects(id))me.capabilities=[...me.capabilities,'tasks_admin',...(nativeTasks.projects?['projects_admin']:[])];
        if(feedbackHost){
          const fb=await feedbackHost.handle({actor:id,method:'GET',url:new URL('http://localhost/api/phase2/v1/feedback/capabilities')});
          if(fb.is_triage)me.capabilities=[...new Set([...me.capabilities,'feedback_admin'])];
        }
        if(workplaceOriginAllowed(req,ingress)&&
          await attendanceHost.admitted(req).catch(()=>false))me.workplace_attendance=true;
        json(res,200,me);return;
      }
      if(/^\/api\/projects\/[^/]+\/execution(?:\/|$)/.test(url.pathname)){
        if(!projectExecution)throw fail(404,'Not found');await postgresCore.authorize(id);
        const result=await projectExecution.handle({actor:id,method,url,body:()=>body(req,projectExecution.capabilities.management&&method==='POST'&&/\/execution\/management\/import_preview$/.test(url.pathname)?3000000:32768),operationId:req.headers['idempotency-key']});
        if(identity.user(req)!==id)throw fail(401,'Login required');await postgresCore.authorize(id);json(res,200,result);return;
      }
      if(url.pathname==='/api/admin/projects/intake'||url.pathname==='/api/admin/projects/intake/preview'){
        if(!projectExecution?.handleIntake)throw fail(404,'Not found');
        await postgresCore.authorize(id);const result=await projectExecution.handleIntake({actor:id,method,url,body:()=>body(req,url.pathname.endsWith('/preview')&&method==='POST'?3000000:32768)});
        if(identity.user(req)!==id)throw fail(401,'Login required');await postgresCore.authorize(id);json(res,200,result);return;
      }
      if(url.pathname.startsWith('/api/admin/projects/master-data/')){
        if(!projectExecution?.handleFirmMaster)throw fail(404,'Not found');
        await postgresCore.authorize(id);const result=await projectExecution.handleFirmMaster({actor:id,method,url,body:()=>body(req,32768),operationId:req.headers['idempotency-key']});
        if(identity.user(req)!==id)throw fail(401,'Login required');await postgresCore.authorize(id);json(res,200,result);return;
      }
      if(url.pathname==='/api/admin/projects/management-access'){
        if(!projectExecution?.handleManagementAccess)throw fail(404,'Not found');
        await postgresCore.authorize(id);
        const result=await projectExecution.handleManagementAccess({actor:id,method,body:()=>body(req,32768)});
        if(identity.user(req)!==id)throw fail(401,'Login required');await postgresCore.authorize(id);json(res,200,result);return;
      }
      if(nativeTasks?.projects&&(url.pathname==='/api/projects'||url.pathname.startsWith('/api/projects/')||url.pathname==='/api/admin/projects'||url.pathname.startsWith('/api/admin/projects/'))){
        await postgresCore.authorize(id);
        const result=await projectRoute(nativeTasks.projects,{actor:id,method,url,body:()=>body(req,32768)});
        if(identity.user(req)!==id)throw fail(401,'Login required');
        await postgresCore.authorize(id);json(res,200,result);return
      }
      if(nativeTasks&&(url.pathname.startsWith('/api/tasks/')||url.pathname.startsWith('/api/admin/tasks/'))){
        await postgresCore.authorize(id);
        const result=await nativeTasksRoute(nativeTasks,{actor:id,method,url,body:()=>body(req,32768)});
        if(identity.user(req)!==id)throw fail(401,'Login required');
        await postgresCore.authorize(id);json(res,200,result);return;
      }
      if(url.pathname.startsWith('/api/tasks/')){
        if(!taskPreview)throw fail(404,'Not found');
        const linked=identity.taskIdentity(req);if(linked&&taskPreview.accountFor(id)!==linked.taskId)throw fail(403,'Task access unavailable');
        const sourceGuard=({roomId,messageId},actor=id)=>{social.active(roomId,actor,messageId);if(db.prepare('SELECT 1 FROM group_policies WHERE room_id=? AND restrict_sharing=1').get(roomId))throw fail(403,'Sharing is restricted')};
        const result=await taskPreview.handle({actor:id,method,url,body:()=>body(req,32768),sourceGuard,onChange:ids=>updates.users(ids)});json(res,200,result);return;
      }
      if(meetingService&&(url.pathname==='/api/meetings'||url.pathname.startsWith('/api/meetings/'))){await postgresCore.authorize(id);await meetingService.handle({req,res,url,actor:id,method,body,json,identity});return;}
      if(coreRoutes){
        if(postgresPasswordIdentity&&!postgresDomainAdmin&&method==='GET'&&url.pathname==='/api/me'){await postgresCore.authorize(id);json(res,200,admin.me(id));return}
        await coreRoutes({req,res,url,actor:id,method,body,json,identity});return;
      }
      if(method==='GET'&&url.pathname==='/api/translation/status'){const {enabled,languages,provider}=translation.ready();json(res,200,{enabled,languages,provider});return;}
      if(method==='POST'&&url.pathname==='/api/translation/draft'){json(res,200,await translation.draft(id,await body(req),()=>identity.user(req)));return;}
      if(method==='GET'&&url.pathname==='/api/me'){json(res,200,admin.me(id));return;}
      if(method==='GET'&&url.pathname==='/api/updates'){
        const result=await updates.wait(id,url.searchParams,res);if(res.destroyed)return;
        identity.user(req);json(res,200,result);return;
      }
      // Publish only successful changes to authorized members, or only the acting user for private preferences.
      const changedRooms=new Set(),privateChange={active:false};
      if(method==='POST')res.once('finish',()=>{
        if(res.statusCode>=200&&res.statusCode<300){if(privateChange.active)updates.users([id]);if(changedRooms.size)updates.rooms([...changedRooms])}
      });
      if(extendedProfiles&&url.pathname==='/api/directory'&&method==='GET'){
        json(res,200,{...profiles.directory(id),starred_contact_ids:starredContacts.list(id)});return;
      }
      if(extendedProfiles&&url.pathname==='/api/me/starred-contacts'&&method==='POST'){
        const data=await body(req);const result=transaction(()=>starredContacts.set(id,data));
        privateChange.active=result.changed;json(res,200,result);return;
      }
      if(extendedProfiles&&url.pathname==='/api/me/profile'){
        if(method==='GET'){json(res,200,{profile:profiles.get(id)});return;}
        if(method==='POST'){
          const data=await body(req,Math.ceil(maxAvatarBytes/3)*4+4096);
          const result=transaction(()=>profiles.save(id,data));
          if(result.changed)res.once('finish',()=>updates.users([id,...rooms.people(id,-1).map(person=>person.id)]));
          json(res,200,{profile:result.profile});return;
        }
        throw fail(405,'Method not allowed');
      }
      const avatar=extendedProfiles&&url.pathname.match(/^\/api\/people\/([a-z][a-z0-9_-]{2,39})\/avatar$/);
      if(avatar&&method==='GET'){profiles.avatar(id,avatar[1],res);return;}
      if(url.pathname==='/api/me/chat-list'){
        if(method==='GET'){json(res,200,postgresWorkspace?(await postgresWorkspace.chatList(id))??{version:0,preferences:defaultChatListPreferences()}:workspace.chatList(id));return;}
        if(method==='POST'){
          const data=await body(req);
          const prefs=postgresWorkspace?await postgresWorkspace.saveChatList(id,data):transaction(()=>workspace.saveChatList(id,data));
          privateChange.active=prefs.changed;
          json(res,200,prefs);return;
        }
        throw fail(405,'Method not allowed');
      }
      if(url.pathname.startsWith('/api/admin/')){
        const action=url.pathname.slice('/api/admin/'.length);
        if(method==='GET'){
          if(action==='employees')json(res,200,{employees:admin.directory(id)});
          else if(action==='departments')json(res,200,{departments:admin.departments(id)});
          else if(action==='sessions')json(res,200,{sessions:admin.sessions(id)});
          else if(action==='audit')json(res,200,{logs:admin.logs(id)});
          else if(action==='system'){const stats=admin.stats(id);json(res,200,{...stats,translation:translation.ready()});}
          else throw fail(404,'Not found');return;
        }
        if(method==='POST'){
          const data=await body(req);
          if(action==='departments'){json(res,200,transaction(()=>admin.department(id,data)));return}
          if(action==='employees'&&data.action==='create'){
            admin.requireCap(id,'accounts');if(mode!=='pilot')throw fail(409,'Account creation is limited to a separate pilot database');
            const created=await identity.provision(data,()=>{identity.user(req);admin.requireCap(id,'accounts')},created=>admin.audit(id,'employee.create',created.id));
            json(res,201,{employee:created,employees:admin.directory(id)});return;
          }
          if(action==='employees'){const result=transaction(()=>admin.employee(id,data));if(typeof data.id==='string')updates.users([data.id]);json(res,200,result);return}
          throw fail(404,'Not found');
        }
        throw fail(405,'Method not allowed');
      }
      const management=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/management$/);
      if(management){
        if(method==='GET'){
          const result=url.searchParams.has('history')?groups.history(management[1],id,url.searchParams.get('before')):groups.get(management[1],id);
          json(res,200,result);return;
        }
        if(method==='POST'){const data=await body(req);const result=groups.modify(management[1],id,data);updates.users(result.audience);json(res,200,result.result);return}
        throw fail(405,'Method not allowed');
      }
      if(url.pathname==='/api/self-chat'&&method==='POST'){const result=personal.self(id);privateChange.active=true;json(res,result.replayed?200:201,result);return;}
      if(url.pathname==='/api/labels'){
        if(method==='GET'){json(res,200,{labels:personal.labels(id)});return}
        if(method==='POST'){const result=personal.label(id,await body(req));privateChange.active=true;json(res,200,result);return}
        throw fail(405,'Method not allowed');
      }
      const markPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/marked-unread$/);
      if(markPath&&method==='POST'){const result=personal.unread(markPath[1],id,await body(req));privateChange.active=true;json(res,200,result);return;}

      if(url.pathname==='/api/important'&&method==='GET'){json(res,200,{entries:workspace.important(id),chats:rooms.list(id).filter(r=>r.flagged_at)});return;}
      if(url.pathname==='/api/activity'&&method==='POST'){json(res,200,activity.heartbeat(id,await body(req)));return;}
      if(url.pathname==='/api/inbox'){
        if(method==='GET'){json(res,200,activity.inbox(id));return}
        if(method==='POST'){json(res,200,activity.read(id,await body(req)));return}
        throw fail(405,'Method not allowed')
      }
      const personalPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/(draft|archive|translation-preferences|scheduled|activity|chat-flag)$/);
      if(personalPath){
        const [,r,action]=personalPath;
        if(method==='GET'){
          if(action==='draft')json(res,200,{draft:workspace.draft(r,id)});
          else if(action==='translation-preferences')json(res,200,workspace.translation(r,id));
          else if(action==='scheduled')json(res,200,{scheduled:schedules.list(r,id)});
          else if(action==='activity')json(res,200,activity.roomActivity(r,id));
          else throw fail(405,'Method not allowed');return;
        }
        if(method==='POST'){
          const data=await body(req,65536);
          if(action==='draft'){const result=transaction(()=>workspace.saveDraft(r,id,data));privateChange.active=!result.conflict;json(res,200,result)}
          else if(action==='archive'){privateChange.active=true;json(res,200,workspace.archive(r,id,data))}
          else if(action==='chat-flag'){const result=rooms.flag(id,r,data);privateChange.active=true;json(res,200,result)}
          else if(action==='translation-preferences'){privateChange.active=true;json(res,200,workspace.translation(r,id,data))}
          else if(action==='scheduled'){const result=schedules.modify(r,id,data);json(res,data.action==='create'?201:200,result)}
          else throw fail(405,'Method not allowed');return;
        }
        throw fail(405,'Method not allowed')
      }
      if(method==='GET'&&url.pathname==='/api/search'){json(res,200,queries.global(id,url.searchParams));return;}
      if(method==='GET'&&url.pathname==='/api/people'){json(res,200,{people:rooms.people(id)});return;}
      if(url.pathname==='/api/rooms'){
        if(method==='GET'){json(res,200,{rooms:rooms.list(id)});return;}
        if(method==='POST'){const created=rooms.create(id,await body(req));changedRooms.add(created.room.id);json(res,created.replayed?200:201,created);return;}
        throw fail(405,'Method not allowed');
      }
      const preferences=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/preferences$/);
      if(preferences&&method==='POST'){const result=rooms.preferences(id,preferences[1],await body(req));privateChange.active=true;json(res,200,result);return;}
      const batchPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/(forward|bulk-hide)$/);
      if(batchPath&&method==='POST'){
        const data=await body(req,32768);
        if(batchPath[2]==='bulk-hide'){const result=actions.bulkHide(batchPath[1],id,data);privateChange.active=true;json(res,200,result);return}
        groups.assertShare(batchPath[1]);const result=actions.forward(batchPath[1],id,data);for(const d of data.destinations)changedRooms.add(d);json(res,result.replayed?200:201,result);return;
      }
      const socialPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/social$/);
      if(socialPath&&method==='GET'){const room=socialPath[1];json(res,200,{...social.snapshot(room,id),threads:threads.summary(room,id),pins:actions.pins(room,id),flags:personal.flags(room,id)});return;}
      const actionPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\/([a-f0-9-]+)\/(reaction|hide|recall|thread|thread-read|attachment|pin|flag|translation|link-check|text-preview)$/);
      if(actionPath){
        const [,r,m,action]=actionPath;
        if(action==='attachment'&&method==='GET'){
          const preview=url.searchParams.get('preview')==='1';
          if(!member(r,id))throw fail(403,'Not a room member');
          if(!preview)groups.assertShare(r);
          attachments.download(r,id,m,res,url.searchParams.get('part'),preview);return;
        }
        if(action==='text-preview'&&method==='GET'){json(res,200,textPreview.read(r,id,m,url.searchParams.get('part')));return;}
        if(action==='link-check'&&method==='GET'){
          const child=url.searchParams.get('thread');
          if(child===null)social.active(r,id,m);else threads.checkReply(r,id,m,child);
          json(res,200,{ok:true});return;
        }
        if(action==='translation'&&method==='POST'){json(res,200,await translation.message(r,id,m,await body(req),()=>identity.user(req)));return;}
        if(action==='thread'&&method==='GET'){json(res,200,threads.list(r,id,m));return;}
        if(method==='POST'){
          if(action==='flag'){const result=personal.flag(r,id,m,await body(req));privateChange.active=true;json(res,200,result);return;}
          if(action==='hide')privateChange.active=true;else changedRooms.add(r);
          if(action==='pin'){json(res,200,actions.pin(r,id,m,await body(req)));return;}
          if(action==='reaction'){json(res,200,social.react(r,id,m,await body(req)));return;}
          if(action==='hide'){json(res,200,social.hide(r,id,m));return;}
          if(action==='recall'){json(res,200,social.recall(r,id,m));return;}
          if(action==='thread'){const data=await body(req);const result=transaction(()=>{rooms.assertMembershipEpoch(r,id,data.membership_epoch);return threads.send(r,id,m,data)});json(res,result.replayed?200:201,result);return;}
          if(action==='thread-read'){json(res,200,threads.read(r,id,m,await body(req)));return;}
        }
        throw fail(405,'Method not allowed');
      }
      const editPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\/([a-f0-9-]+)\/edit$/);
      if(editPath&&method==='POST'){
        if(!member(editPath[1],id))throw fail(403,'Not a room member');
        const edit=await body(req);
        social.active(editPath[1],id,editPath[2]);
        if(actions.forwarded(editPath[2]))throw fail(409,'Forwarded content cannot be edited');
        // A text edit cannot silently add a mention. Preserve selected members still present in the text.
        const result=state.edit(editPath[1],id,editPath[2],edit);changedRooms.add(editPath[1]);
        json(res,200,{...result,message:project(result.message,id)});return;
      }
      const eventPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/events$/);
      if(eventPath&&method==='GET'){
        if(!member(eventPath[1],id))throw fail(403,'Not a room member');
        const page=events.page(eventPath[1],url.searchParams.get('after')??'0');
        json(res,200,{...page,events:page.events.map(e=>({...e,message:project(e.message,id)}))});return;
      }
      const auxiliary=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/(read|search)$/);
      if(auxiliary){
        const [,room,action]=auxiliary;
        if(postgresWorkspace&&action==='read'){
          if(method==='GET'){json(res,200,{readers:await postgresWorkspace.roomReaders(room,id)});return;}
          if(method==='POST'){
            const {seq}=await body(req);
            const result=await postgresWorkspace.markRead(room,id,seq);
            if(result.changed)changedRooms.add(room);
            json(res,200,{last_seq:result.last_seq});return;
          }
          throw fail(405,'Method not allowed');
        }
        if(!member(room,id))throw fail(403,'Not a room member');
        if(action==='read'&&method==='GET'){
          json(res,200,{readers:db.prepare(`
            SELECT m.user_id,u.name,COALESCE(rr.last_seq,0) AS last_seq
            FROM members m JOIN users u ON u.id=m.user_id
            LEFT JOIN room_reads rr ON rr.room_id=m.room_id AND rr.user_id=m.user_id
            WHERE m.room_id=? ORDER BY m.user_id`).all(room)});return;
        }
        if(action==='read'&&method==='POST'){
          const {seq}=await body(req);
          if(!Number.isSafeInteger(seq)||seq<0||(seq!==0&&!db.prepare('SELECT 1 FROM messages WHERE room_id=? AND seq=?').get(room,seq)))throw fail(400,'Invalid room cursor');
          const before=db.prepare('SELECT last_seq FROM room_reads WHERE room_id=? AND user_id=?').get(room,id)?.last_seq??0;
          if(seq>before)changedRooms.add(room);
          db.prepare(`INSERT INTO room_reads(room_id,user_id,last_seq) VALUES (?,?,?)
            ON CONFLICT(room_id,user_id) DO UPDATE SET last_seq=MAX(room_reads.last_seq,excluded.last_seq)`).run(room,id,seq);
          json(res,200,{last_seq:db.prepare('SELECT last_seq FROM room_reads WHERE room_id=? AND user_id=?').get(room,id).last_seq});return;
        }
        if(action==='search'&&method==='GET'){json(res,200,queries.room(room,id,url.searchParams));return;}
        throw fail(405,'Method not allowed');
      }
      const windowPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\/window$/);
      if(windowPath){
        if(method!=='GET')throw fail(405,'Method not allowed');
        json(res,200,messageWindow.query(windowPath[1],id,url.searchParams,{hybridWorkspace:!!postgresWorkspace}));return;
      }
      const galleryPath=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\/gallery$/);
      if(galleryPath){
        if(method!=='GET')throw fail(405,'Method not allowed');
        json(res,200,messageGallery.query(galleryPath[1],id,url.searchParams));return;
      }
      const match=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages$/);
      if(!match)throw fail(404,'Not found');
      const room=match[1];if(!member(room,id))throw fail(403,'Not a room member');
      if(method==='GET'){
        const raw=url.searchParams.get('after')??'0';
        if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw fail(400,'Invalid cursor');
        const after=Number(raw);
        const rows=db.prepare('SELECT '+messageFields+' '+messageJoins+' WHERE m.room_id=? AND m.seq>? ORDER BY m.seq LIMIT 101').all(room,after);
        const more=rows.length>100;const messages=rows.slice(0,100);
        json(res,200,{messages:messages.map(m=>project(m,id)),next:messages.at(-1)?.seq??after,more});return;
      }
      if(method==='POST'){
        const data=await body(req,7*1024*1024);
        if(typeof data.client_id!=='string'||!/^[a-f0-9-]{36}$/.test(data.client_id))throw fail(400,'Valid client_id required');
        if(typeof data.text!=='string'||!data.text.trim()||data.text.length>4000)throw fail(400,'Invalid message');
        const reply=data.reply_to??null;
        if(reply!==null&&(typeof reply!=='string'||!db.prepare('SELECT 1 FROM messages WHERE room_id=? AND id=?').get(room,reply)))throw fail(400,'Reply target must be in this room');
        const quoteRange=state.parseReplyRange(reply,data.reply_range);
        const mentionIds=social.validateMentions(room,data,data.text);
        const spans=social.validateSpans(room,data,data.text,mentionIds);
        const files=attachments.validateList(data);
        const format=formats.validate(data.text,data.format);
        let messageId;
        db.exec('BEGIN IMMEDIATE');
        try{
        rooms.assertMembershipEpoch(room,id,data.membership_epoch);
        const previous=row(id,data.client_id);
        if(previous){
          attachments.verify(previous.id);
          const prior=attachments.list(previous.id);
          if(previous.room_id!==room||previous.text!==data.text||previous.reply_to!==reply||JSON.stringify(state.originalReplyRange(previous.id))!==JSON.stringify(quoteRange)||
             JSON.stringify(social.existingMentions(previous.id))!==JSON.stringify(mentionIds)||JSON.stringify(social.originalSpans(previous.id))!==JSON.stringify(spans)||
             JSON.stringify(prior.map(a=>[a.filename,a.sha256]))!==JSON.stringify(files.map(a=>[a.filename,a.sha256]))||JSON.stringify(formats.original(previous.id))!==JSON.stringify(format))throw fail(409,'Idempotency conflict');
          const response={message:project(state.get(previous.id),id),replayed:true,draft:workspace.draft(room,id)};db.exec('COMMIT');json(res,200,response);return;
        }
        if(reply!==null){social.active(room,id,reply);state.assertReplyRange(reply,quoteRange)}
        messageId=randomUUID();
          db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at,reply_to) VALUES (?,?,?,?,?,?,?)').run(messageId,room,id,data.client_id,data.text,new Date().toISOString(),reply);
          state.putReplyRange(messageId,quoteRange);
          social.putMentions(messageId,mentionIds);social.putSpans(messageId,spans);
          attachments.insertList(messageId,files);formats.put(messageId,format);
          if(workspace.clearAfterSend(room,id,data.draft_version,data.draft_text))privateChange.active=true;
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e}
        changedRooms.add(room);json(res,201,{message:project(state.get(messageId),id),replayed:false,draft:workspace.draft(room,id)});return;
      }
      throw fail(405,'Method not allowed');
    } catch(e){const policyStatus=e.code==='P2201'?403:e.code==='P2202'?409:undefined;const status=e.status??policyStatus??500;if(!res.headersSent)json(res,status,{error:e.status||policyStatus?e.message:'Internal error'});else res.end();}
  });
  return {
    async start(){if(attendanceHost&&!await attendanceHost.ready())throw Error('Attendance schema or grants not ready');if(feedbackHost&&!await feedbackHost.ready())throw Error('Feedback schema not ready');if(projectExecution&&!await projectExecution.ready())throw Error('Project execution schema not ready');if(phase2&&!await phase2.ready())throw Error('Phase 2 schema not ready');if(coreRoutes&&!await postgresCore.health())throw Error('PostgreSQL core schema not ready');if(nativeTasks&&!await nativeTasks.ready())throw Error('Native Tasks schema not ready');if(meetingService&&!await meetingService.schemaReady())throw Error('Meeting schema not ready');await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});if(coreRoutes)postgresCore.start?.();else schedules.start();meetingService?.start();nativeTasks?.start?.();taskPreview?.start(ids=>updates.users(ids));return 'http://127.0.0.1:'+server.address().port;},
    async close(){schedules.close();testLeave?.close();if(nativeTasks)await nativeTasks.close?.();if(taskPreview)await taskPreview.close();if(meetingService)await meetingService.close();if(coreRoutes)await postgresCore.close?.();updates.close();await new Promise(resolve=>server.close(resolve));db.close();},
    snapshot(path){db.prepare('VACUUM INTO ?').run(path);},
    dispatch(req,res){server.emit('request',req,res);},
    provision:identity.provision,
    provisionBatch:identity.provisionBatch,
    bootstrapAdmin:id=>transaction(()=>admin.bootstrap(id))
  };
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const mode=process.env.DICE_MODE??'fixture';
  const dice=createDice({translationProvider:mode==='fixture'&&process.env.DICE_LOCAL_TRANSLATION==='1'?localTranslationProvider():null,database:resolve(process.env.DICE_DB??(mode==='fixture'?'.data/dice-v023-dev.sqlite':'.data/dice-pilot.sqlite')),port:Number(process.env.PORT??18823),mode,uiVersion:process.env.DICE_UI_VERSION});
  console.log('Local '+mode+' prototype: '+await dice.start());
  for(const s of ['SIGINT','SIGTERM'])process.once(s,async()=>{await dice.close();process.exit(0);});
}
