import { newState } from '../src/domain.mjs';
import { memoryStore } from '../src/store.mjs';
import { createLeaveHandler } from '../src/api.mjs';

export const ORIGIN='https://leave.fixture.invalid';
export const TODAY='2026-12-20';
export const CSRF='session-bound-fixture-token';
export const WORK_DATE='2026-12-21';
export const NOW=()=>new Date('2026-12-20T03:00:00Z');
export function state() {
  const week=[[],...Array.from({length:5},()=>[[480,720],[780,1020]]),[]];
  return newState({
    employees:{
      employee:{active:true,team:'a',approvers:['reviewer'],employmentStart:'2026-01-01'},
      peer:{active:true,team:'a',approvers:['reviewer'],employmentStart:'2026-01-01'},
      reviewer:{active:true,team:'a',approvers:[]},
      outsider:{active:true,team:'b',approvers:[]},
      owner:{active:true,admin:true},
    },
    schedules:{employee:{revision:'s1',timeZone:'Asia/Ho_Chi_Minh',week,holidays:['2026-12-25','2027-01-01']}},
    types:{
      annual:{revision:'p1',debit:true,dayMinutes:480,units:['day','am','pm','hour'],
        monthlyAccrualMinutes:320,carryoverLimitMinutes:960,carryoverExpiry:'03-31'},
      unpaid:{revision:'p1',debit:false,dayMinutes:480,units:['day','am','pm','hour']},
    },
  });
}
export const grant=(minutes=3840,year=2026)=>({employee:'employee',type:'annual',
  effective:`${year}-01-01`,expires:`${year}-12-31`,reference:`opening-${year}`,minutes});
export const selection=(unit='day',from=WORK_DATE,to=from)=>({unit,from,to});
export function harness() {
  const store=memoryStore({tenant:state(),other:state()});
  const handler=createLeaveHandler({enabled:true,store,origin:ORIGIN,now:NOW,authenticate:async req=>{
    const actor=req.headers.get('x-fixture-actor');
    return actor?{actor,tenant:'tenant',csrf:CSRF,expiresAt:NOW().valueOf()+60_000}:null;
  }});
  let seq=0;
  async function api(path,{actor='employee',body,idempotency,origin=ORIGIN,csrf=CSRF}={}) {
    const init={headers:{...(actor?{'x-fixture-actor':actor}:{})}};
    if (body!==undefined) Object.assign(init,{method:'POST',body:JSON.stringify(body),headers:{...init.headers,
      origin,'x-dice-csrf':csrf,'content-type':'application/json','idempotency-key':idempotency||`test-${++seq}`}});
    const res=await handler(new Request(ORIGIN+'/api/workplace/leave'+path,init));
    return {status:res.status,data:await res.json()};
  }
  return {store,handler,api};
}
