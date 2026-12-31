import {admin} from '../../residual-output/fixtures.mjs';
export const miss='REA_NO_MATCH_20261213';
export const email='qa-nine@example.invalid';
export function directory(restricted,attendance=null){
 const f=admin(restricted,!restricted);
 if(!restricted)f.capabilities.push('profiles');
  return {...f,read(path,method){
   if(path==='/api/info'&&attendance?.advertisePublicly)return {...f.read(path,method),workplace_attendance:true};
   if(path==='/api/me'&&attendance?.admitted)return {...f.read(path,method),workplace_attendance:true};
   if(path==='/api/workplace/attendance/today'&&attendance){
    f.calls.push([method,path]);
    if(method!=='GET'){f.denied.push([method,path]);throw Error(method+' '+path)}
    return {canConfigure:attendance.canConfigure===true,employee:{id:attendance.employeeId||'qa-owner'}};
   }
  if(!restricted&&method==='GET'&&['/api/admin/staff-record?user_id=qa-09','/api/admin/staff-record?user_id=qa-08'].includes(path)){
   f.calls.push([method,path]);
   const id=new URL(path,'http://fixture.invalid').searchParams.get('user_id');
   return {available:true,id,record:{work_email:id==='qa-09'?email:'qa-eight@example.invalid'},secondary_department_ids:[],fields:[],values:[]};
  }
  return f.read(path,method);
 }};
}
