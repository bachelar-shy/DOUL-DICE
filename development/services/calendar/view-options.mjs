import {bad,choice,object,zone} from './validation.mjs';
const bool=x=>{if(typeof x!=='boolean')throw bad();return x};
const minute=x=>{if(!Number.isInteger(x)||x<0||x>1440||x%15)throw bad();return x};
export function validateViewOptions(raw){
 const o=object(raw),allowed=['weekStart','duration','eventStyle','dimPast','workingHours','weekNumbers','secondaryZone','defaultReminder'];
 if(Object.keys(o).some(k=>!allowed.includes(k)))throw bad();
 const w=object(o.workingHours);
 if(Object.keys(w).some(k=>!['enabled','start','end'].includes(k)))throw bad();
 const start=minute(w.start),end=minute(w.end);if(start>=end||start===1440)throw bad();
 return {weekStart:choice(o.weekStart,[0,1]),duration:choice(o.duration,[15,30,45,60,90,120]),eventStyle:choice(o.eventStyle,['block','text']),dimPast:bool(o.dimPast),
 workingHours:{enabled:bool(w.enabled),start,end},weekNumbers:bool(o.weekNumbers),secondaryZone:o.secondaryZone===null?null:zone(o.secondaryZone),defaultReminder:o.defaultReminder===null?null:choice(o.defaultReminder,[0,5,10,15,30,60,120,1440])}
}
