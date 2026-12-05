// Existing accounts use their established password verifier. No synthetic login,
// no public bind and no implicit database creation.
import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {localTranslationProvider} from '../services/translation.mjs';
const file=resolve(process.argv[2]||'');
if(process.argv.length!==3||!(await stat(file)).isFile()||((await stat(file)).mode&0o077))throw Error('Private runtime configuration required');
const cfg=JSON.parse(await readFile(file,'utf8'));
if(cfg.mode!=='existing-password-pilot'||cfg.host!=='127.0.0.1'||!Number.isInteger(cfg.port)||!Number.isInteger(cfg.pgPort)||cfg.pgPort<1||cfg.pgPort>65535||cfg.port!==18826||typeof cfg.identity!=='string'||typeof cfg.pgPassword!=='string'||cfg.pgPassword.length<32||cfg.pgDatabase!=='dice'||cfg.pgUser!=='dice_runtime')throw Error('Invalid dedicated pilot configuration');
if(!((await stat(cfg.identity)).isFile())||((await stat(cfg.identity)).mode&0o077))throw Error('Private identity database required');
const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const pool=new pg.Pool({host:cfg.host,port:cfg.pgPort,user:cfg.pgUser,password:cfg.pgPassword,database:cfg.pgDatabase,max:12,connectionTimeoutMillis:3000,application_name:'dice-existing-password-pilot'});
pool.on('error',()=>console.error('PostgreSQL connection interrupted'));
let svc,closing=false;
async function stop(){
 if(closing)return;closing=true;
 try{await svc?.close()}finally{await pool.end()}
}
try{
 if((await pool.query("SELECT value FROM dice_meta WHERE key='legacy_migration'")).rows[0]?.value!=='verified-schema15')throw Error('Verified migration target required');
 svc=createDice({database:cfg.identity,mode:'pilot',port:cfg.port,uiVersion:'v024',postgresCore:createPostgresMessages(pool,{translationProvider:cfg.localTranslation===true?localTranslationProvider():null}),postgresWebFixture:true,postgresPasswordIdentity:true,postgresDomainAdmin:cfg.domainAdmin===true});
 const base=await svc.start();
 console.log(JSON.stringify({status:'ready',base,mode:'existing-password-pilot',backend:'postgres',identity:'local-password-verifier'}));
 for(const s of ['SIGINT','SIGTERM'])process.once(s,async()=>{await stop();process.exit(0)});
}catch(e){console.error('DICE password pilot startup failed: '+(e.code||e.message));await stop();process.exitCode=1}
