// DICE organization policy. Optional v19 migration; an absent table retains
// v18 behavior. A present but invalid/missing singleton fails closed.
const fail=(status,message)=>Object.assign(Error(message),{status});
export const defaultMessengerPolicy=()=>({revision:0,group_limit:100,edit_allowed:true,edit_seconds:null,recall_allowed:true,recall_seconds:null});
const timeOk=v=>v===null||Number.isSafeInteger(v)&&v>=1&&v<=31536000;
export function validateMessengerPolicy(data){
 const keys=['revision','group_limit','edit_allowed','edit_seconds','recall_allowed','recall_seconds'];
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==keys.length||keys.some(k=>!Object.hasOwn(data,k))||!Number.isSafeInteger(data.revision)||data.revision<0||data.revision>=2147483647||!Number.isSafeInteger(data.group_limit)||data.group_limit<2||data.group_limit>100||typeof data.edit_allowed!=='boolean'||typeof data.recall_allowed!=='boolean'||!timeOk(data.edit_seconds)||!timeOk(data.recall_seconds))throw fail(400,'Invalid messenger policy');
 return Object.fromEntries(keys.map(k=>[k,data[k]]));
}
export async function readMessengerPolicy(c,{lock=false}={}){
 const exists=(await c.query("SELECT to_regclass('dice_org_messenger_policy') IS NOT NULL AS present")).rows[0].present;
 if(!exists)return {available:false,policy:defaultMessengerPolicy()};
 const row=(await c.query('SELECT revision,group_limit,edit_allowed,edit_seconds,recall_allowed,recall_seconds FROM dice_org_messenger_policy WHERE singleton=TRUE'+(lock?' FOR SHARE':''))).rows[0];
 if(!row)throw fail(503,'Messenger policy unavailable');
 try{return {available:true,policy:validateMessengerPolicy(row)}}catch{throw fail(503,'Messenger policy unavailable')}
}
export async function updateMessengerPolicy(c,input){
 const data=validateMessengerPolicy(input);
 const current=await readMessengerPolicy(c);
 if(!current.available)throw fail(503,'Messenger policy migration required');
 if(current.policy.revision!==data.revision)throw fail(409,'Messenger policy changed. Refresh and try again.');
 const keys=['group_limit','edit_allowed','edit_seconds','recall_allowed','recall_seconds'];
 if(keys.every(k=>data[k]===current.policy[k]))return {...current,changed:false};
 const {rows:[row]}=await c.query('UPDATE dice_org_messenger_policy SET revision=revision+1,group_limit=$1,edit_allowed=$2,edit_seconds=$3,recall_allowed=$4,recall_seconds=$5 WHERE singleton=TRUE AND revision=$6 RETURNING revision,group_limit,edit_allowed,edit_seconds,recall_allowed,recall_seconds',[...keys.map(k=>data[k]),data.revision]);
 if(!row)throw fail(409,'Messenger policy changed. Refresh and try again.');
 return {available:true,policy:validateMessengerPolicy(row),changed:true};
}
export function messagePolicyAllows(policy,action,createdAt,now=Date.now()){
 if(!['edit','recall'].includes(action)||!policy[action+'_allowed'])return false;
 const seconds=policy[action+'_seconds'];
 if(seconds===null)return true;
 const t=Date.parse(createdAt);
 return Number.isFinite(t)&&Number.isFinite(now)&&now>=t&&now-t<=seconds*1000;
}
export async function assertMessagePolicy(c,action,createdAt){
 const {policy}=await readMessengerPolicy(c,{lock:true});
 if(!messagePolicyAllows(policy,action,createdAt))throw fail(403,action==='edit'?'Organization message editing policy denies this action':'Organization message recall policy denies this action');
}
