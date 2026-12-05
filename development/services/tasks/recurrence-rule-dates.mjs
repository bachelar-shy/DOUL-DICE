// Finite, explicitly reviewed schedule; no implicit endless recurrence.
// Vietnam local calendar and original day-of-month are retained.
const bad=()=>Object.assign(Error('Invalid recurrence rule dates'),{status:400});
const local=ms=>new Date(ms+7*3600000).toISOString().slice(0,16);
function parse(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v))throw bad();
 const n=Date.parse(v+':00+07:00');if(!Number.isFinite(n)||local(n)!==v)throw bad();return n
}
export function ruleDates({first_due,last_due,frequency}={},now=new Date()){
 const first=parse(first_due),last=parse(last_due);
 if(!['daily','weekly','monthly'].includes(frequency)||first<=+now||last<first||last>+now+366*86400000)throw bad();
 const [y,m,d]=first_due.slice(0,10).split('-').map(Number),[h,minute]=first_due.slice(11).split(':').map(Number);
 const dates=[];
 for(let i=0;i<367;i++){
  const ms=frequency==='monthly'?Date.UTC(y,m-1+i,Math.min(d,new Date(Date.UTC(y,m+i,0)).getUTCDate()),h-7,minute):first+i*(frequency==='weekly'?7:1)*86400000;
  if(ms>last)break;
  dates.push(local(ms))
 }
 if(dates.length<2||dates.length>366)throw bad();
 return dates
}
