import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,realpath,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const worker=fileURLToPath(new URL('./fixture_worker.py',import.meta.url));
const fail=(status,message)=>Object.assign(new Error(message),{status});
const actions=new Set(['create','create_reconcile','edit_task','delete_prepare','delete_task','classify','recheck','done','extend','hold','resume','reopen','priority_set','plan_set','subtask_add','subtask_check','subtask_delete','reply_add','favorite_project','confirm','template_save','template_remove','filter_save','filter_remove','recurrence_create','recurrence_rule_save','recurrence_rule_state','assignment_accept','assignment_propose','assignment_decide']);
const string=(v,max=200)=>typeof v==='string'&&v.length>0&&v.length<=max;
// Synthetic-only preview. The server must explicitly enable it in fixture mode.
export async function createTaskPreview({source,python,accounts,root}={}){
  if(!source||!python||!accounts||typeof accounts!=='object')throw Error('Task preview configuration required');
  source=await realpath(source);root=root||await mkdtemp(join(tmpdir(),'dice-task-preview-'));
  root=await realpath(root);if(source===root||(await readdir(root)).length)throw Error('Empty synthetic fixture directory required');await writeFile(join(root,'.dice-task-synthetic'),'DICE synthetic fixture\n',{flag:'wx',mode:0o600});
  const mapping=new Map(Object.entries(accounts));
  if(new Set(mapping.values()).size!==mapping.size||[...mapping.values()].some(v=>!/^demo[0-4]$/.test(v)))throw Error('Invalid fixture mapping');
  let queue=Promise.resolve();
  function call(payload){
    const operation=()=>new Promise((resolve,reject)=>{
      const child=spawn(python,['-I','-B',worker,source,root],{cwd:root,env:{HOME:root,LANG:'en_US.UTF-8',PATH:'/usr/bin:/bin'},stdio:['pipe','pipe','ignore']});
      let output='',done=false;
      const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(value)};
      const timer=setTimeout(()=>{child.kill();finish(fail(503,'Task preview timeout'))},15000);
      child.on('error',()=>finish(fail(503,'Task preview unavailable')));
      child.stdin.on('error',()=>finish(fail(503,'Task preview unavailable')));
      child.stdout.setEncoding('utf8');child.stdout.on('data',d=>{output+=d;if(output.length>4000000){child.kill();finish(fail(503,'Task preview output limit'))}});
      child.on('close',code=>{if(code!==0)return finish(fail(503,'Task preview unavailable'));try{const result=JSON.parse(output);if(result.status!==200)return finish(fail(result.status,result.data.error));finish(null,result.data)}catch{finish(fail(503,'Task preview response invalid'))}});
      child.stdin.end(JSON.stringify(payload));
    });
    const next=queue.then(operation,operation);queue=next.catch(()=>{});return next;
  }
  let tickTimer=null,ticking=false;
  const changedUsers=accounts=>[...mapping].filter(([,v])=>accounts.includes(v)).map(([k])=>k);
  function start(onChange){
    if(tickTimer)return;
    tickTimer=setInterval(async()=>{
      if(ticking)return;ticking=true;
      try{const result=await call({actor:'__fixture_worker__',action:'recurrence_tick',data:{}});if(result._changed_accounts?.length)onChange(changedUsers(result._changed_accounts))}
      catch{}finally{ticking=false}
    },60000);tickTimer.unref?.();
  }
  async function close(){if(tickTimer){clearInterval(tickTimer);tickTimer=null}await queue}
  return Object.freeze({root,start,close,has:actor=>mapping.has(actor),accountFor:actor=>mapping.get(actor)||null,async handle({actor,method,url,body,sourceGuard,onChange=()=>{}}){
    const account=mapping.get(actor);if(!account)throw fail(403,'Task access unavailable');
    let action,data={},sourceLinks=[];
    if(method==='GET'&&url.pathname==='/api/tasks/view'){action='view';for(const k of ['archive','deleted','deleted_page','page','period','category','search','start','end','employee'])if(url.searchParams.has(k))data[k]=[url.searchParams.get(k)];}
    else if(method==='GET'&&url.pathname==='/api/tasks/detail'){action='detail';data.id=url.searchParams.get('id');if(!string(data.id,100))throw fail(400,'Invalid task');}
    else if(method==='GET'&&url.pathname==='/api/tasks/replies'){action='replies';data.id=url.searchParams.get('id');if(!string(data.id,100))throw fail(400,'Invalid task');}
    else if(method==='POST'&&url.pathname==='/api/tasks/recurrence-preview'){
      action='recurrence_preview';data=await body();
      if(!data||typeof data!=='object'||Array.isArray(data))throw fail(400,'Invalid recurrence request');
    }
    else if(method==='POST'&&url.pathname==='/api/tasks/action'){
      const input=await body();if(!input||!actions.has(input.action)||!input.data||typeof input.data!=='object'||Array.isArray(input.data))throw fail(400,'Invalid task action');
      action=input.action;data={...input.data};delete data.expected_account;
      if(input.source!==undefined||input.sources!==undefined){
        if(input.source!==undefined&&input.sources!==undefined)throw fail(400,'Invalid source');
        const raw=input.sources??[input.source];
        if(action!=='create'||!Array.isArray(raw)||raw.length<1||raw.length>10||raw.some(x=>!x||!string(x.roomId)||!string(x.messageId)))throw fail(400,'Invalid source');
        sourceLinks=raw.map(x=>({roomId:x.roomId,messageId:x.messageId}));
        if(new Set(sourceLinks.map(x=>x.roomId)).size!==1||new Set(sourceLinks.map(x=>x.messageId)).size!==sourceLinks.length)throw fail(400,'Invalid source');
        for(const link of sourceLinks)await sourceGuard(link);
      }
      if(action==='create'&&data.assign_employee){
        // Assignee is a DICE ID; the Task engine enforces assignment permission.
        const assignee=mapping.get(data.assign_employee);if(!assignee)throw fail(403,'Task assignee unavailable');
        for(const link of sourceLinks)await sourceGuard(link,data.assign_employee);
        data.assign_employee=assignee;
      }
    }else throw fail(404,'Not found');
    const result=await call({actor:account,action,data,sources:sourceLinks});
    const changed=result._changed_accounts||[];delete result._changed_accounts;
    if(changed.length)onChange(changedUsers(changed));
    result.source_links={};
    for(const [id,links] of Object.entries(result.source_sets||{})){
      const allowed=[];for(const link of links){try{await sourceGuard(link);allowed.push(link)}catch{}}
      if(allowed.length){result.source_sets[id]=allowed;result.source_links[id]=allowed[0]}else{delete result.source_sets[id];if(result.source_cards)delete result.source_cards[id];}
    }
    if(result.assignment_candidates){const reverse=new Map([...mapping].map(([k,v])=>[v,k]));result.assignment_candidates=result.assignment_candidates.filter(x=>reverse.has(x.id)).map(x=>({id:reverse.get(x.id),name:x.name}));}
    if(action==='view'){
      const snapshot={...result};delete snapshot.now;
      result.task_revision=createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
    }
    return result;
  }});
}
