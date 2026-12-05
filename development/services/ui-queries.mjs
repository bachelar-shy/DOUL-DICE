import {messageFields,messageJoins} from './message-state.mjs';

const fail=(status,message)=>Object.assign(new Error(message),{status});
const fold=text=>String(text??'').normalize('NFC').toLocaleLowerCase('und').normalize('NFC');
const pageSize=50;
const visibleMessage=[
  'NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id)',
  'NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=?)'
];
const searchText='instr(dice_search_fold(COALESCE(me.text,m.text)),?)>0';

function query(raw){
  const q=String(raw??'').trim().normalize('NFC');
  if(!q||q.length>120)throw fail(400,'Search query must contain 1–120 characters');
  return fold(q);
}
function beforeCursor(raw){
  if(raw===null)return null;
  const before=Number(raw);
  if(!/^[1-9]\d*$/.test(raw)||!Number.isSafeInteger(before))throw fail(400,'Invalid search cursor');
  return before;
}
function validateDate(date){
  const time=Date.parse(date);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==date)throw fail(400,'Invalid date filter');
}

export function createUiQueries(db,rooms,project){
  db.function('dice_search_fold',{deterministic:true},fold);
  function messagePage(join,clauses,values,before,projectMessage){
    if(before!==null){clauses.push('m.seq<?');values.push(before);}
    const rows=db.prepare('SELECT '+messageFields+' '+messageJoins+join+' WHERE '+clauses.join(' AND ')+' ORDER BY m.seq DESC LIMIT ?').all(...values,pageSize+1);
    const page=rows.slice(0,pageSize);
    return {messages:page.map(projectMessage),next_before:rows.length>pageSize?page.at(-1).seq:null};
  }
  function global(user,params){
    const q=query(params.get('q')),scope=params.get('scope')??'all',before=beforeCursor(params.get('before'));
    if(!['all','messages','chats','people'].includes(scope))throw fail(400,'Invalid search scope');
    if(before!==null&&scope!=='all'&&scope!=='messages')throw fail(400,'Invalid search cursor');
    const accessible=rooms.list(user),byId=new Map(accessible.map(r=>[r.id,r]));
    const result={messages:[],chats:[],people:[],next_before:null};
    if(scope==='all'||scope==='messages'){
      Object.assign(result,messagePage(
        ' JOIN members access ON access.room_id=m.room_id AND access.user_id=?',
        [searchText,...visibleMessage],[user,q,user],before,
        m=>({...project(m,user),room_name:byId.get(m.room_id)?.name??''})
      ));
    }
    if(before===null&&(scope==='all'||scope==='chats'))result.chats=accessible.filter(r=>fold(r.name).includes(q)).slice(0,pageSize);
    if(before===null&&(scope==='all'||scope==='people'))result.people=rooms.people(user).filter(p=>fold(p.name).includes(q)||fold(p.id).includes(q)).slice(0,pageSize);
    return result;
  }
  function room(roomId,user,params){
    const q=query(params.get('q')),sender=params.get('sender'),from=params.get('from'),to=params.get('to');
    const clauses=['m.room_id=?',searchText,...visibleMessage],values=[roomId,q,user];
    if(sender){
      if(!rooms.member(roomId,sender))throw fail(400,'Invalid sender filter');
      clauses.push('m.sender_id=?');values.push(sender);
    }
    for(const [date,op] of [[from,'>='],[to,'<=']]){
      if(!date)continue;
      validateDate(date);
      clauses.push('date(m.created_at)'+op+'?');values.push(date);
    }
    if(from&&to&&from>to)throw fail(400,'Invalid date range');
    return messagePage('',clauses,values,beforeCursor(params.get('before')),m=>project(m,user));
  }
  return {global,room};
}
