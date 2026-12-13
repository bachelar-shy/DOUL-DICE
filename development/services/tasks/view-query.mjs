// Filter before pagination and count only authorized display values.
// The bounded candidate cap is explicit: never silently claim full coverage.
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const day=v=>new Date(+new Date(v)+7*3600000).toISOString().slice(0,10);
const norm=v=>String(v??'').normalize('NFKC').toLocaleLowerCase('en');
const safePage=v=>Math.min(100000,Math.max(1,Number.isSafeInteger(Number(v))?Number(v):1));
// Read-only preference supplied by the browser. 800 UUIDs fit the existing
// 32 KiB native task request limit. Rank never expands row visibility.
const orderLimit=800;
export function parseViewQuery(q,order=[]){
 if(!q.has('scope'))return null;
 const scope=q.get('scope'),kind=q.get('kind')||'all',sort=q.get('sort')||'due',search=(q.get('q')||'').trim(),month=q.get('month')||'',date=q.get('date')||'';
 if(!['all','assigned-to','assigned-by','today','upcoming','calendar','completed','deleted','linked'].includes(scope)&&!(scope.startsWith('project:')&&uuid.test(scope.slice(8))))throw fail(400,'Invalid task filter');
 if(!Array.isArray(order)||order.length>orderLimit||order.some(id=>typeof id!=='string'||!uuid.test(id)||id!==id.toLowerCase())||new Set(order).size!==order.length)throw fail(400,'Invalid task order');
 if(sort==='custom'?scope!=='all':order.length>0)throw fail(400,'Invalid task order');
 if(!['all','action','followup'].includes(kind)||!['due','urgency','priority','title','custom'].includes(sort)||search.length>100||search.includes('\0')||month&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||date&&!/^\d{4}-\d\d-\d\d$/.test(date))throw fail(400,'Invalid task filter');
 return {scope,kind,sort,search:norm(search),month,date,...(sort==='custom'?{order}:{})};
}
export async function filterViewRows(rows,{filter,actor,now,authorize,scope,size,pageNum}){
 if(rows.length>5000)throw fail(413,'Too many tasks; narrow the filter');
 const today=day(now),matched=[],calendar_counts={};
 const chosen=filter.scope===scope||scope==='active'&&!['completed','deleted','linked'].includes(filter.scope);
 const f=chosen?filter:{scope:'default',kind:'all',sort:'due',search:'',month:'',date:''};
 for(const r of rows){
  const mode=f.scope,own=r.owner_id===actor;
  if(mode==='all'||['today','upcoming','calendar','assigned-to'].includes(mode)){if(!own)continue}
  if(mode==='assigned-to'&&!r.assignment_id)continue;
  if(mode==='assigned-by'&&!(r.tracked_assignment_id&&own||r.requester_id===actor&&!r.requester_check_id))continue;
  if(mode.startsWith('project:')&&r.category_id!==mode.slice(8))continue;
  if(f.kind!=='all'&&r.kind!==f.kind)continue;
  const due=day(r.due_at),planned=r.planned_on||'',calendarDay=planned||due;
  if(mode==='today'&&due>today&&planned!==today||mode==='upcoming'&&due<=today)continue;
  if(mode==='calendar'&&f.month&&!calendarDay.startsWith(f.month+'-'))continue;
  let title=r.title;
  if(r.has_source&&(f.search||f.sort==='title')){
   const source=await authorize(r.id);
   if(source.restricted)title='Source access unavailable';
  }
  if(f.search&&!norm([title,r.category_name,r.owner_name].join(' ')).includes(f.search))continue;
  if(mode==='calendar'){
   calendar_counts[calendarDay]=(calendar_counts[calendarDay]||0)+1;
   if(f.date&&calendarDay!==f.date)continue
  }
  matched.push({r,title})
 }
 const rank=r=>r.status==='active'&&+new Date(r.due_at)<+now?0:r.status==='active'?1:r.status==='hold'?2:3;
 const priority=r=>({high:0,normal:1,low:2})[r.priority]??1;
 const positions=f.sort==='custom'?new Map(f.order.map((id,i)=>[id,i])):null;
 const position=r=>positions.get(r.id)??orderLimit;
 function compare(a,b){
  if(positions)return position(a.r)-position(b.r);
  if(f.sort==='title')return a.title.localeCompare(b.title);
  if(f.sort==='priority')return priority(a.r)-priority(b.r);
  if(f.sort==='urgency')return rank(a.r)-rank(b.r);
  return 0
 }
 matched.sort((a,b)=>compare(a,b)||(+new Date(a.r.due_at)-+new Date(b.r.due_at))||a.r.id.localeCompare(b.r.id));
 const total=matched.length,pages=Math.max(1,Math.ceil(total/size)),page=Math.min(safePage(pageNum),pages);
 // Supply only owned IDs from this same authorized result. Never persist a
 // partial search or a single page as the order of the entire collection.
 const custom=positions&&f.kind==='all'&&!f.search;
 return {page,pages,total,...(custom?{custom_order:total<=orderLimit?matched.map(x=>x.r.id):null}:{}),rows:matched.slice((page-1)*size,page*size).map(x=>x.r),calendar_counts}
}
