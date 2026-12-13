import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPostgresTasks} from '../services/tasks/postgres-tasks.mjs';
import {nativeTasksRoute} from '../services/tasks/native-routes.mjs';
import {id,sample} from './communication-order-fixture.mjs';

const now=new Date('2026-12-01T00:00:00Z');
function fixture(){
 const orders=new Map(),rows=[...sample('A',5),...sample('B',3)];
 const db={ready:true,rows,orders,enabled:new Set(['A','B']),writes:0};
 const client={
  release(){},
  async query(sql,args){
   if(/^(BEGIN|COMMIT|ROLLBACK)/.test(sql))return {};
   if(sql.includes('employee_profiles')&&!sql.includes('LIMIT 201')){
    const [id]=args;
    return {rows:db.enabled.has(id)?[{id,user_id:id,enabled:1,role:'member',name:id}]:[]};
   }
   if(sql.includes('to_regclass'))return {rows:[{available:db.ready}]};
   if(sql.includes('SELECT revision,task_ids'))return {rows:[orders.get(args.join(':'))].filter(Boolean)};
   if(sql.includes('INSERT INTO dice_tasks.personal_order')){
    const [actor,presentation,task_ids,revision]=args,key=actor+':'+presentation;
    if((orders.get(key)?.revision??0)!==revision)return {rows:[]};
    orders.set(key,{revision:revision+1,task_ids:[...task_ids]});db.writes++;
    return {rows:[{revision:revision+1}]};
   }
   if(sql.includes('LIMIT 5001')){
    assert.equal(args.length,1);assert.match(sql,/i\.owner_id=\$1/);
    // Return foreign and restricted rows to exercise the service's second check.
    return {rows};
   }
   if(sql.includes('COUNT(*)')||sql.includes('count(*)'))return {rows:[{n:0,overdue:0,due_today_or_overdue:0}]};
   if(sql.startsWith('SELECT '))return {rows:[]};
   assert.fail('Unexpected write: '+sql);
  }
 };
 const pool={connect:async()=>client};
 const request=(actor,path,data)=>nativeTasksRoute(createPostgresTasks(pool,{clock:()=>now}),{
  actor,method:data?'POST':'GET',url:new URL('/api/tasks/'+path,'http://127.0.0.1'),body:async()=>data
 });
 return {...db,db,request,read:(actor,presentation='list')=>request(actor,'view?scope=all&sort=custom&order_view='+presentation),
  move:(actor,options={})=>request(actor,'personal-order',{id:id(3),target:id(1),after:false,presentation:'list',revision:0,...options})};
}
test('Native route persists the owned rank across independent services and isolates actor and presentation',async()=>{
 const f=fixture();
 for(const [i,row] of f.rows.entries()){
  row.status=i===1?'hold':'active';
  row.category_id=id(900);
 }
 assert.equal((await f.read('A')).active_page.order_revision,0);
 assert.deepEqual(await f.move('A'),{revision:1});
 assert.deepEqual((await f.read('A')).tasks.map(x=>x.id),[3,1,2,4,5].map(id));
 assert.deepEqual((await f.read('A','board')).tasks.map(x=>x.id),[1,2,3,4,5].map(id));
 await assert.rejects(f.move('A',{presentation:'board',target:id(2)}),{status:409});
 assert.deepEqual(await f.move('A',{presentation:'board'}),{revision:1});
 assert.deepEqual((await f.read('A','board')).tasks.map(x=>x.id),[3,2,1,4,5].map(id));
 assert.deepEqual((await f.read('B')).tasks.map(x=>x.id),[10001,10002,10003].map(id));
 await assert.rejects(f.move('B'),{status:409});
 assert.deepEqual(await f.move('B',{id:id(10003),target:id(10001)}),{revision:1});
 assert.equal((await f.read('A')).active_page.order_revision,1);
 assert.deepEqual(f.rows.slice(0,3).map(r=>[r.status,r.revision]),[['active',1],['hold',1],['active',1]]);
});
test('Unavailable schema, expired rank, disabled actor and newly restricted rows cannot be written',async()=>{
 const f=fixture();
 f.db.ready=false;
 assert.equal((await f.read('A')).active_page.order_revision,null);
 await assert.rejects(f.move('A'),{status:503});
 f.db.ready=true;
 await assert.rejects(f.move('A',{actor:'B'}),{status:400});
 await assert.rejects(f.move('A',{presentation:'project'}),{status:400});
 f.rows[2].project_archived_at=now;
 await assert.rejects(f.move('A'),{status:409});
 f.rows[2].project_archived_at=null;
 f.rows[2].assignment_state='cancelled';
 await assert.rejects(f.move('A'),{status:409});
 f.rows[2].assignment_state=null;
 await f.move('A');
 await assert.rejects(f.move('A'),{status:409});
 f.enabled.delete('A');
 await assert.rejects(f.read('A'),{status:403});
 await assert.rejects(f.move('A',{revision:1}),{status:403});
 assert.equal(f.db.writes,1);
});

test('PC Custom UI writes through the native route and a fresh browser store reads back the rank',async()=>{
 const source=['tasks-ui','tasks-management-ui'].map(name=>readFileSync(new URL('../apps/web/v018/'+name+'.js',import.meta.url),'utf8')).join('\n');
 const f=fixture();
 function client(actor){
  const elements={'tasks-error':{},'tasks-search':{value:''},'tasks-list':{querySelectorAll:()=>[]},'tasks-detail':{querySelectorAll:()=>[]}};
  const store=new Map();
  const env={person:{id:actor},uiLanguage:()=> 'en',t:x=>x,URLSearchParams,clearTimeout,window:{},
   document:{documentElement:{dataset:{}},querySelector:()=>null,addEventListener(){}},$:id=>elements[id],
   localStorage:{getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)},
   api:(path,method,data)=>f.request(actor,path.slice('/api/tasks/'.length),data)
  };
  return runInNewContext(source+`
   renderTaskView=()=>{};
   nativeTasksEnabled=true;taskSort='custom';
   ({load:loadTaskView,rows:taskRows,reorder:()=>{
    const [first,,last]=taskRows();reorderTask(last,first,false);
   },saving:()=>taskOrderSaving})
  `,env);
 }
 const a=client('A');await a.load();
 a.reorder();
 assert.equal(a.saving(),true);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(a.saving(),false);
 assert.deepEqual(a.rows().slice(0,3).map(x=>x.id),[3,1,2].map(id));
 const fresh=client('A');await fresh.load();
 assert.deepEqual(fresh.rows().slice(0,3).map(x=>x.id),[3,1,2].map(id));
 const b=client('B');await b.load();
 assert.deepEqual(b.rows().map(x=>x.id),[10001,10002,10003].map(id));
});
