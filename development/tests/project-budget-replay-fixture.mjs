// Four phases from Monograph 6720287 Reorder.GIF. IDs and actor are synthetic.
// The fixture persists only the order between mounts; never sort the fee GET response.
export const names = ['Pre-Design','Schematic Design','Design Development','Construction Administration'];
export const steps = [
 ['drag',3,2,[0,1,3,2]], ['drag',1,2,[0,3,1,2]], ['drag',1,3,[0,1,2,3]],
 ['up',3,2,[0,1,3,2]], ['down',2,3,[0,1,2,3]]
];
export function budgetFixture(){
 const phases=names.map((name,i)=>({
  name,id:'00000000-0000-4000-8000-00000000010'+i,state:'planned',team_count:3,
  forecast_start:['2022-11','2022-12','2023-01','2023-02'][i]+'-01',
  forecast_finish:['2022-11-30','2022-12-31','2023-01-31','2023-02-28'][i],
  budget:{budget_minor:'2500000'},fee_type:'fixed',phase_revision:1,fee_revision:1
 }));
 const project={id:'00000000-0000-4000-8000-000000000010',role:'manager',name:'Budget replay'};
 const path='/api/projects/'+project.id+'/execution/';
 const writes=[], reads=[];
 let ids=phases.map(p=>p.id);
 async function api(method,url,data,options){
  if(method==='GET'){
   reads.push(url);
   if(url===path+'master-data/fee-plan')return {
    plan:{revision:1,currency:'USD',scale:2,services_minor:'10000000',consultants_minor:'0',direct_minor:'0',fee_type:'fixed',allocations:[],source:'fixture'},
    phases:structuredClone(phases),can_write:true,consultants:[],
    totals:{allocated_minor:'10000000',total_planned_minor:'10000000',unallocated_minor:'0'}
   };
   if(url===path+'phases/order')return {phase_ids:[...ids],revision:writes.length,can_write:true};
  }
  if(method!=='POST'||url!==path+'phases/order'||data.expected_revision!==writes.length||
     Object.keys(data).sort().join()!=='expected_revision,phase_ids,reason'||!data.reason.trim()||
     !options.idempotencyKey||[...ids].sort().join()!==[...data.phase_ids].sort().join())throw Error('Unexpected fixture request '+url);
  ids=[...data.phase_ids]; writes.push(structuredClone(data));
  return {revision:writes.length,phase_ids:[...ids],can_write:true};
 }
 return {api,project,phases,writes,reads};
}
export async function mountBudget(createMasterUI,root,api,project){
 root.replaceChildren();
 let dialog;
 const ui=createMasterUI({api,locale:'en',localDate:'2026-12-13',isValid:()=>true,
  refresh:()=>void mountBudget(createMasterUI,root,api,project),
  openDialog:d=>{dialog=d;root.append(d);d.showModal()},
  closeDialog:()=>{dialog.close();dialog.remove()},
  section:parent=>{
   const header=document.createElement('header'),box=document.createElement('div');
   parent.append(header,box);return {header,box};
  }});
 await ui.feePlan(root,project);
}
