const bad=()=>Object.assign(Error('Invalid recurrence dates'),{status:400});
const local=ms=>new Date(ms+7*3600000).toISOString().slice(0,16);
// Anchored to the originally requested local day, not the previous clamped month.
export function recurrenceDates({first_due,frequency,count}={},now=new Date()){
 if(typeof first_due!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(first_due)||!['daily','weekly','monthly'].includes(frequency)||!Number.isInteger(count)||count<2||count>12)throw bad();
 const first=Date.parse(first_due+':00+07:00');
 if(!Number.isFinite(first)||local(first)!==first_due||first<=+now)throw bad();
 const [y,m,d]=first_due.slice(0,10).split('-').map(Number),[h,minute]=first_due.slice(11).split(':').map(Number);
 const dates=Array.from({length:count},(_,i)=>{
  if(frequency!=='monthly')return first+i*(frequency==='weekly'?7:1)*86400000;
  const end=new Date(Date.UTC(y,m+i,0)).getUTCDate();
  return Date.UTC(y,m-1+i,Math.min(d,end),h-7,minute)
 });
 if(dates.some(x=>!Number.isFinite(x)||x>+now+366*86400000))throw bad();
 return dates.map(local);
}
