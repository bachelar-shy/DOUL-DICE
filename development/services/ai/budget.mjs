import {withPgTransaction} from '../postgres-workspace.mjs';
const kinds=['responses','decisions'];
const validLimit=n=>Number.isSafeInteger(n)&&n>0&&n<=100000;
function dates(clock){
 const day=new Date(+clock()+7*3600000).toISOString().slice(0,10);
 return {day,month:day.slice(0,7)+'-01'}
}
export function createAiBudget(pool,{dailyCalls,monthlyCalls,clock=()=>new Date()}={}){
 if(!pool||!validLimit(dailyCalls)||!validLimit(monthlyCalls)||dailyCalls>monthlyCalls)throw TypeError('Invalid AI usage limits');
 // Reservation is serialized by the shared month row then day row, always
 // in that order. READ COMMITTED observes the locked row's latest value;
 // SERIALIZABLE snapshot retries are unnecessary and can exhaust under burst.
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'READ COMMITTED'});
 return Object.freeze({
  async ready(){const {rows:[r]}=await pool.query("SELECT to_regclass('dice_ai.schema_version') IS NOT NULL AS available");return r?.available===true&&(await pool.query('SELECT version FROM dice_ai.schema_version')).rows.map(x=>x.version).join(',')==='1'},
  async reserve({kind,requests=1}={}){
   if(!kinds.includes(kind)||requests!==1)throw TypeError('Invalid AI reservation');
   return tx(async c=>{
    const {day,month}=dates(clock),periods=[['month',month,monthlyCalls],['day',day,dailyCalls]];
    for(const [k,d] of periods)await c.query('INSERT INTO dice_ai.call_budget(period_kind,period_start) VALUES($1,$2) ON CONFLICT DO NOTHING',[k,d]);
    for(const [k,d,limit] of periods){
     const {rows:[r]}=await c.query('SELECT requests FROM dice_ai.call_budget WHERE period_kind=$1 AND period_start=$2 FOR UPDATE',[k,d]);
     if(r.requests>=limit)return false
    }
    for(const [k,d] of periods)await c.query('UPDATE dice_ai.call_budget SET requests=requests+1 WHERE period_kind=$1 AND period_start=$2',[k,d]);
    return true
   })
  },
  async record({kind,status,usage}={}){
   if(!kinds.includes(kind)||!['received','unavailable'].includes(status))throw TypeError('Invalid usage metric');
   const tokens=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000?n:0,day=dates(clock).day;
   await pool.query('INSERT INTO dice_ai.daily_usage(day,kind,received,failed,input_tokens,output_tokens) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(day,kind) DO UPDATE SET received=dice_ai.daily_usage.received+EXCLUDED.received,failed=dice_ai.daily_usage.failed+EXCLUDED.failed,input_tokens=dice_ai.daily_usage.input_tokens+EXCLUDED.input_tokens,output_tokens=dice_ai.daily_usage.output_tokens+EXCLUDED.output_tokens',[day,kind,Number(status==='received'),Number(status==='unavailable'),tokens(usage?.input_tokens),tokens(usage?.output_tokens)])
  },
  async status(){
   const {day,month}=dates(clock);
   const {rows}=await pool.query("SELECT period_kind,requests FROM dice_ai.call_budget WHERE (period_kind='day' AND period_start=$1) OR (period_kind='month' AND period_start=$2)",[day,month]);
   const {rows:usage}=await pool.query('SELECT kind,received,failed,input_tokens::text,output_tokens::text FROM dice_ai.daily_usage WHERE day=$1 ORDER BY kind',[day]);
   return {day,limits:{daily_calls:dailyCalls,monthly_calls:monthlyCalls},reserved:{daily:rows.find(x=>x.period_kind==='day')?.requests??0,monthly:rows.find(x=>x.period_kind==='month')?.requests??0},usage}
  }
 })
}
