// Only synthetic rows. Exercise the actual route, native view and query with
// a read-only repository double. No credentials, listener or external DB.
import assert from 'node:assert/strict';
import {nativeView} from '../services/tasks/native-view.mjs';
import {nativeTasksRoute} from '../services/tasks/native-routes.mjs';

export const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
export const sample=(owner='A',count=3)=>Array.from({length:count},(_,i)=>({
 id:id(i+1+(owner==='B'?10000:0)),title:'Task '+(i+1),owner_id:owner,owner_name:owner,
 category_name:'General',due_at:new Date(Date.UTC(2027,1,1+i)).toISOString(),
 revision:1,status:'active',kind:'action',priority:i===1?'high':'normal'
}));
export async function view(actor,path,method='GET',body,rows=[...sample(),...sample('B')]){
 const data={
  async view(user,query,order){
   assert.equal(user,actor);
   const c={async query(sql,params){
    assert.ok(sql.startsWith('SELECT '),'fixture disallows writes');
    if(sql.includes('LIMIT 5001')){
     assert.equal(params[0],actor);
     assert.match(sql,/AND i\.owner_id=\$1/);
     // Deliberately include another actor to test the second owner check.
     return {rows};
    }
    if(sql.startsWith('SELECT count(*)::int AS n'))return {rows:[{n:0}]};
    if(sql.startsWith('SELECT count(*) FILTER'))return {rows:[{overdue:0,due_today_or_overdue:0}]};
    return {rows:[]}
   }};
   return nativeView(c,user,{id:user},new Date('2026-12-01T00:00:00Z'),query,
    r=>({...r,user:r.owner_id,user_name:r.owner_name,display_status:r.status,task_type:r.kind}),order)
  }
 };
 return nativeTasksRoute(data,{actor,url:new URL(path,'http://127.0.0.1'),method,body:async()=>body});
}
