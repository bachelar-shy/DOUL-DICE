// Explicit review only. Task deadlines always use Vietnam time.
(()=>{
const zone='Asia/Ho_Chi_Minh';
const failure=reason=>({ok:false,reason});
function parts(now){const f=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});const p=Object.fromEntries(f.formatToParts(now).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
function add(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function parse(value,now=new Date()){
 let s=String(value??'').normalize('NFC').toLowerCase().trim().replace(/\s+/g,' '),date,rest,assumption=null;
 if(!Number.isFinite(+now))return failure('invalid-clock');
 const explicit=/^(\d{4}-\d{2}-\d{2})(?:\s+|t)(.+)$/.exec(s);
 if(explicit){date=explicit[1];rest=explicit[2];const x=new Date(date+'T12:00:00Z');if(!Number.isFinite(+x)||x.toISOString().slice(0,10)!==date)return failure('invalid-date')}
 else {const m=/^(tomorrow|today|내일|오늘|ngày mai|hôm nay)\s*(?:at\s+|lúc\s+)?(.+)$/.exec(s);if(!m)return failure('explicit-date-required');date=add(parts(now),['tomorrow','내일','ngày mai'].includes(m[1])?1:0);rest=m[2]}
 let hour,min=0,period=null,match;
 if((match=/^(오전|오후)\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?$/.exec(rest))){period=match[1]==='오후'?'pm':'am';hour=Number(match[2]);min=Number(match[3]||0)}
 else if((match=/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/.exec(rest))){hour=Number(match[1]);min=Number(match[2]||0);period=match[3]}
 else if((match=/^(\d{1,2})(?:h| giờ)(?:\s*(\d{1,2})(?:\s*phút)?)?\s*(sáng|chiều|tối)?$/.exec(rest))){hour=Number(match[1]);min=Number(match[2]||0);period=match[3]?match[3]==='sáng'?'am':'pm':null;if(!period&&hour<13)return failure('ambiguous-time')}
 else if((match=/^(\d{2}):(\d{2})$/.exec(rest))){hour=Number(match[1]);min=Number(match[2])}
 else if((match=/^(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?$/.exec(rest))){hour=Number(match[1]);min=Number(match[2]||0);if(hour>=1&&hour<=12){period='pm';assumption='korean-workday-pm'}}
 else return failure('ambiguous-time');
 if(period){if(hour<1||hour>12)return failure('invalid-time');hour=hour%12+(period==='pm'?12:0)}
 if(!Number.isInteger(hour)||hour<0||hour>23||min<0||min>59)return failure('invalid-time');
 return {ok:true,local:date+'T'+String(hour).padStart(2,'0')+':'+String(min).padStart(2,'0'),zone,assumption}
}
// A recognized suffix is only a proposal. Keep literal title and existing deadline
// until the user explicitly applies it; never auto-submit.
function suffix(value,now=new Date()){
 const s=String(value??'');if(s.length>300)return null;
 const pattern=/(?:^|\s)(?:today|tomorrow|오늘|내일|ngày mai|hôm nay|\d{4}-\d{2}-\d{2})(?=\s|\d|t)/giu;
 let m;while((m=pattern.exec(s))){const start=m.index+(/^\s/.test(m[0])?1:0),phrase=s.slice(start).trim(),title=s.slice(0,start).trimEnd();if(!title)continue;const proposal=parse(phrase,now);if(proposal.ok)return {start,phrase,title,proposal,original:s}}
 return null
}
function quickDay(key,now=new Date()){
 if(!Number.isFinite(+now))return null;
 const date=parts(now),day=new Date(date+'T12:00:00Z').getUTCDay();
 const offsets={today:0,tomorrow:1,weekend:(6-day+7)%7,nextweek:((8-day)%7)||7};
 return Object.hasOwn(offsets,key)?add(date,offsets[key]):null
}
globalThis.DiceMobileDate={parse,suffix,quickDay};
})();
