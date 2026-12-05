// Disposable two-process test worker. The harness supplies a local fixture
// connection and dedicated SQLite synthetic identity file.
import {createRequire} from 'node:module';
import {createDice} from '../../services/server.mjs';
import {createPostgresMessages} from '../../services/postgres-messages.mjs';
const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
if(!process.env.DICE_QA_DB||!process.env.DICE_QA_PG_PORT)throw Error('Test fixture configuration required');
const pool=new pg.Pool({host:'127.0.0.1',port:Number(process.env.DICE_QA_PG_PORT),user:'postgres',password:process.env.DICE_QA_PG_PASSWORD,database:'postgres',application_name:'dice-synthetic-worker',max:5,connectionTimeoutMillis:2000});
pool.on('error',()=>{});
const svc=createDice({database:process.env.DICE_QA_DB,postgresCore:createPostgresMessages(pool),postgresWebFixture:true});
console.log(JSON.stringify({base:await svc.start(),pid:process.pid}));
let closing=false;for(const signal of ['SIGTERM','SIGINT'])process.once(signal,async()=>{if(closing)return;closing=true;await svc.close();await pool.end();process.exit(0)});
