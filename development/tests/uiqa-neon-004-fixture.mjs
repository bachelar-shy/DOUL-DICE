import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPostgresTasks} from '../services/tasks/postgres-tasks.mjs';

export const today = '2026-12-12T17:15:00Z'; // December 13 00:15 in Vietnam.
export const captureClock = '2026-12-06T03:00:00Z';
const moments = {
 yesterday:'2026-12-12T16:45:00Z',
 tomorrow:'2026-12-13T17:15:00Z',
 now:today,
 capturedSunday:'2026-12-06T05:00:00Z',
 capturedMonday:'2026-12-07T08:00:00Z'
};
const employee = {id:'qa-owner',name:'Fixture owner',role:'employee'};
export async function projectedTasks(clock) {
 const makeRow = (id,due_at,status='active',extras={}) => ({
  id,title:id,due_at,status,owner_id:employee.id,owner_name:employee.name,
  category_id:'qa-category',category_name:'Fixture category',kind:'action',revision:1,...extras
 });
 const rows = [
  ...Object.entries(moments).map(([id,due])=>makeRow(id,due)),
  makeRow('held',moments.yesterday,'hold'), makeRow('done',moments.yesterday,'done'),
  makeRow('summary',moments.yesterday,'active',{
   owner_id:'qa-peer',owner_name:'Fixture peer',visibility:'project',project_id:'qa-project'
  })
 ];
 const client = {
  async query(sql,params) {
   if (sql==='BEGIN ISOLATION LEVEL SERIALIZABLE'||sql==='COMMIT'||sql==='ROLLBACK') return {rows:[]};
   if (sql.includes('JOIN public.employee_profiles e')) {
    assert.deepEqual(params,[employee.id]);
    return {rows:[employee]};
   }
   if (sql.startsWith('SELECT i.*,i.planned_on')) {
    assert.deepEqual(params,[employee.id]);
    return {rows};
   }
   if (sql.startsWith('SELECT room_id,message_id,edit_revision FROM dice_tasks.message_links')) {
    assert.notEqual(params[0],'summary');
    return {rows:[]};
   }
   throw Error('Unexpected fixture query: '+sql);
  },
  release(){}
 };
 const result = await createPostgresTasks({connect:async()=>client},{clock:()=>new Date(clock)}).list(employee.id);
 return Object.fromEntries(result.rows.map(row=>[row.id,row]));
}
export const web = name=>readFileSync(new URL('../apps/web/v018/'+name,import.meta.url),'utf8');
const index = readFileSync(new URL('../apps/web/index-v018.html',import.meta.url),'utf8');
export const cssNames = Array.from(index.matchAll(/href="\/ui\/v018\/([^"]+\.css)"/g),match=>match[1]);
const main = index.match(/<main id="tasks-main"[\s\S]*?<\/main>/)[0].replace(' class="hidden"','');
export const markup = '<!doctype html><html><body><div id="app" class="shell" data-nav="tasks">'
 +'<aside class="sidebar" id="tasks-sidebar"><div id="tasks-filters"></div><div id="tasks-projects"></div></aside>'+main+'</div></body></html>';
export const setup = `
 const $=id=>document.getElementById(id);
 const textNode=(tag,cls,value)=>{const n=document.createElement(tag);n.className=cls;n.textContent=value;return n};
 const icon=()=>textNode('span','icon','');
 const person={id:'qa-owner'};
 let fixtureView;
 const api=async path=>{
  if(path.startsWith('/api/tasks/replies?'))return {rows:[]};
  if(path.startsWith('/api/tasks/view?')){
   const query=new URLSearchParams(path.split('?')[1]);
   const page=Number(query.get('active_page')||1);
   return {...fixtureView,active_page:{page,pages:2},
    tasks:page>1?[]:fixtureView.tasks.filter(row=>query.get('kind')==='all'||row.task_type===query.get('kind'))};
  }
  throw Error('Unexpected fixture request: '+path);
 };
`;
export const mount = `(rows)=>{
 const {now,yesterday,tomorrow,held,done,summary}=rows;
 const filler=Array.from({length:28},(_,i)=>({...yesterday,id:'extra-'+i,title:'Fixture task '+i}));
 fixtureView={me:person,native:true,server_filtered:true,tasks:[
  yesterday,tomorrow,now,held,done,summary,...filler,{...tomorrow,id:'last',title:'Last fixture task',task_type:'followup'}
 ],active_page:{page:1,pages:2}};
 nativeTasksEnabled=true;
 taskView=fixtureView;
 window.fixtureMoves=[];
 openTaskLifecycle=(row,action)=>window.fixtureMoves.push({id:row.id,action});
 renderTaskView();
}`;
