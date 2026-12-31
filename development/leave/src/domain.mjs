import { createHash, randomUUID } from 'node:crypto';

const DAY = 86_400_000;
const LIVE = new Set(['pending', 'approved', 'cancel_pending']);
const APPROVED = new Set(['approved', 'cancel_pending']);
const TZ = 'Asia/Ho_Chi_Minh';

export class LeaveError extends Error {
  constructor(code, status = 400, data) {
    super(code);
    this.status = status;
    this.data = data;
  }
}
const reject = (code, status, data) => { throw new LeaveError(code, status, data); };
const require = (condition, code, status, data) => { if (!condition) reject(code, status, data); };
const integer = (number, min, max) => Number.isSafeInteger(number) && number >= min && number <= max;
const keyPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/;
const key = value => typeof value === 'string' && keyPattern.test(value);
const get = (object, name) => Object.hasOwn(object, name) ? object[name] : undefined;
const datePattern = /^(20\d{2})-(\d\d)-(\d\d)$/;
export function date(value) {
  const match = typeof value === 'string' && datePattern.exec(value);
  require(match, 'invalid_date');
  const t = Date.UTC(+match[1], +match[2] - 1, +match[3]);
  require(new Date(t).toISOString().slice(0, 10) === value, 'invalid_date');
  return t;
}
const iso = timestamp => new Date(timestamp).toISOString().slice(0, 10);
const year = day => Number(day.slice(0, 4));
const total = items => items.reduce((sum, item) => sum + item.minutes, 0);
const sumMap = (items, k) => {
  const map = new Map();
  for (const item of items) map.set(item[k], (map.get(item[k]) || 0) + item.minutes);
  return map;
};
const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, dateStyle: 'short' });
export function workplaceToday(now = new Date()) {
  const v = Object.fromEntries(formatter.formatToParts(now).map(x => [x.type, x.value]));
  return `${v.year}-${v.month.padStart(2,'0')}-${v.day.padStart(2,'0')}`;
}

export function newState({ employees, schedules, types }) {
  return { schemaVersion: 1, employees, schedules, types, requests: [], grants: [], transfers: [], journal: [], receipts: [] };
}

function member(s, id) {
  const e = key(id) && get(s.employees, id);
  require(e?.active === true, 'forbidden', 403);
  return e;
}
function employee(s, actor, id = actor) {
  const me = member(s, actor);
  require(id === actor || me.admin === true, 'forbidden', 403);
  const target = member(s, id);
  return { me, target };
}
function reviewer(s, actor, id) {
  const target = member(s, id);
  require(actor !== id && target.approvers?.includes(actor) && member(s, actor), 'forbidden', 403);
}
function typeFor(s, type) {
  const policy = key(type) && get(s.types, type);
  require(policy, 'invalid_type');
  return policy;
}
function parseSelection(selection, policy) {
  require(selection && typeof selection === 'object', 'invalid_selection');
  const { from, to, unit } = selection;
  const start = date(from), end = date(to);
  require(end >= start && (end - start) / DAY < 90, 'invalid_range');
  require(['day','am','pm','hour'].includes(unit) && policy.units.includes(unit), 'invalid_unit');
  if (unit === 'am' || unit === 'pm' || unit === 'hour') require(from === to, 'single_day_required');
  const result = { from, to, unit };
  if (unit === 'hour') {
    require(integer(selection.startMinute, 0, 1439) && integer(selection.endMinute, 1, 1440) &&
      selection.endMinute > selection.startMinute, 'invalid_hours');
    result.startMinute = selection.startMinute;
    result.endMinute = selection.endMinute;
  }
  return result;
}
function workPeriods(schedule, day, weekday) {
  if (schedule.holidays?.includes(day)) return [];
  const blocks = get(schedule.overrides || {}, day) ?? schedule.week?.[weekday] ?? [];
  require(Array.isArray(blocks), 'invalid_schedule');
  let last = -1;
  for (const block of blocks) {
    require(Array.isArray(block) && integer(block[0], 0, 1439) && integer(block[1], 1, 1440) &&
      block[0] < block[1] && block[0] >= last, 'invalid_schedule');
    last = block[1];
  }
  return blocks;
}
function sliceHalf(periods, am) {
  const paid = periods.reduce((sum, [a,b]) => sum + b - a, 0);
  const cut = Math.floor(paid / 2);
  let offset = 0;
  return periods.flatMap(([a,b]) => {
    const boundary = Math.min(b, Math.max(a, a + cut - offset));
    offset += b - a;
    const chosen = am ? [a,boundary] : [boundary,b];
    return chosen[0] < chosen[1] ? [chosen] : [];
  });
}
function intervals(selection, schedule) {
  const result = [];
  for (let t = date(selection.from); t <= date(selection.to); t += DAY) {
    const day = iso(t);
    let periods = workPeriods(schedule, day, new Date(t).getUTCDay());
    if (selection.unit === 'am' || selection.unit === 'pm') periods = sliceHalf(periods, selection.unit === 'am');
    if (selection.unit === 'hour') periods = periods.map(([a,b]) =>
      [Math.max(a,selection.startMinute), Math.min(b,selection.endMinute)]);
    for (const [start, end] of periods) if (end > start)
      result.push({ day, start, end, minutes: end - start });
  }
  require(result.length, 'no_work_time', 422);
  return result;
}
const demand = slots => [...sumMap(slots, 'day')].map(([day,minutes]) => ({day,minutes}));
function allocationsInUse(s, ignore = '') {
  const debits = s.transfers.flatMap(v => v.allocations);
  for (const r of s.requests) {
    if (r.id === ignore || !LIVE.has(r.state)) continue;
    debits.push(...(r.state === 'pending' ? r.reserve : r.allocations));
  }
  return sumMap(debits, 'lotId');
}
const byExpiry = (a,b) => a.expires.localeCompare(b.expires) || a.id.localeCompare(b.id);
function allocate(s, id, type, days, original) {
  const already = allocationsInUse(s, original?.id);
  const grants = s.grants.filter(lot => lot.employee === id && lot.type === type).sort(byExpiry);
  const result = [];
  for (const {day,minutes} of days) {
    let left = minutes;
    const valid = grants.filter(g => g.entitlementYear === year(day) && g.effective <= day && day <= g.expires);
    require(valid.length, 'balance_unregistered', 409, { day });
    for (const grant of valid) {
      if (!left) break;
      const take = Math.min(left, grant.minutes - (already.get(grant.id) || 0));
      if (take <= 0) continue;
      result.push({ lotId: grant.id, day, minutes: take });
      already.set(grant.id, (already.get(grant.id) || 0) + take);
      left -= take;
    }
    require(left === 0, 'insufficient_balance', 409, { day, requestedMinutes: minutes, missingMinutes: left });
  }
  return result;
}
function reserveDelta(allocations, original) {
  const credit = sumMap(original?.allocations || [], 'lotId');
  return allocations.flatMap(a => {
    const reused = Math.min(a.minutes, credit.get(a.lotId) || 0);
    credit.set(a.lotId, (credit.get(a.lotId) || 0) - reused);
    return a.minutes > reused ? [{ ...a, minutes: a.minutes - reused }] : [];
  });
}
function overlaps(a,b) {
  return a.some(x => b.some(y => x.day === y.day && x.start < y.end && y.start < x.end));
}
function requestById(s, id) {
  const r = s.requests.find(row => row.id === id);
  require(r, 'not_found', 404);
  return r;
}
function noChangePending(s, parentId, exceptId) {
  require(!s.requests.some(r => r.parentId === parentId && r.id !== exceptId && r.state === 'pending'),
    'change_pending', 409);
}
function plan(s, id, type, selection, original, ignoreId) {
  const subject = member(s,id);
  const policy = typeFor(s,type);
  require(typeof policy.revision === 'string' && integer(policy.dayMinutes,1,1440), 'policy_unregistered', 409);
  const schedule = get(s.schedules,id);
  require(schedule?.revision && schedule.timeZone === TZ, 'schedule_unregistered', 409);
  const parsed = parseSelection(selection,policy);
  require((!subject.employmentStart || subject.employmentStart <= parsed.from) &&
    (!subject.employmentEnd || parsed.to <= subject.employmentEnd), 'outside_employment', 409);
  const slots = intervals(parsed,schedule);
  const previous = s.requests.find(r => r.id !== ignoreId && r.id !== original?.id && r.employee === id &&
    LIVE.has(r.state) && overlaps(slots,r.slots));
  require(!previous,'overlap',409,{ requestId: previous?.id });
  const allocations = policy.debit ? allocate(s,id,type,demand(slots),original) : [];
  return { selection: parsed, slots, allocations, reserve: reserveDelta(allocations,original),
    minutes: total(slots), dayMinutes: policy.dayMinutes, scheduleRevision: schedule.revision,
    policyRevision: policy.revision, timeZone: TZ };
}
function mutate(s,r,state,actor,today) {
  r.state = state;
  r.version++;
  s.journal.push({ id: randomUUID(), requestId: r.id, employee: r.employee, actor, action: state, today, version: r.version });
  return structuredClone(r);
}
function requireVersion(r,input) {
  require(r.version === input.version,'version_conflict',409,{ version:r.version });
}
function activeRequest(s,input,actor,scope) {
  const r = requestById(s,input.requestId);
  if (scope === 'own') require(r.employee === actor,'forbidden',403);
  else reviewer(s,actor,r.employee);
  return r;
}

function addGrant(s,input,actor,today,kind) {
  require(key(input.employee), 'invalid_employee');
  const {me,target} = employee(s,actor,input.employee);
  require(me.admin === true, 'forbidden', 403);
  const policy = typeFor(s,input.type);
  require(policy.debit === true, 'invalid_type');
  require(kind==='accrual' || key(input.reference), 'invalid_reference');
  const duplicate = s.grants.find(g => g.employee === input.employee && g.type === input.type &&
    g.kind === kind && g.reference === input.reference);
  const details = { employee:input.employee,type:input.type,kind,reference:input.reference };
  let { effective, expires, minutes } = input;
  if (kind === 'accrual') {
    require(/^20\d{2}-(0[1-9]|1[0-2])$/.test(input.period || ''),'invalid_period');
    const [y,m] = input.period.split('-').map(Number);
    effective = iso(Date.UTC(y,m,0));
    expires = `${y}-12-31`;
    minutes = policy.monthlyAccrualMinutes;
    details.reference = input.period;
    require(effective <= today && target.employmentStart && target.employmentStart <= effective &&
      (!target.employmentEnd || effective <= target.employmentEnd),'accrual_not_due',409);
  }
  date(effective); date(expires);
  require(expires >= effective && year(expires) === year(effective) &&
    integer(minutes,1,1_000_000),'invalid_grant');
  const stored = kind === 'accrual' ? s.grants.find(g => g.employee === input.employee && g.type === input.type &&
    g.kind === kind && g.reference === details.reference) : duplicate;
  require(!stored,'grant_exists',409);
  const lot = { ...details, id:randomUUID(), effective, expires, minutes, entitlementYear:year(effective), policyRevision:policy.revision };
  s.grants.push(lot);
  s.journal.push({ id:randomUUID(), lotId:lot.id, employee:input.employee, actor, today, action:kind, minutes });
  return lot;
}

function carry(s,input,actor,today) {
  require(key(input.employee), 'invalid_employee');
  const {me} = employee(s,actor,input.employee);
  require(me.admin === true,'forbidden',403);
  const policy = typeFor(s,input.type);
  require(integer(input.fromYear,2000,2098),'invalid_period');
  const reference = String(input.fromYear);
  const effective = `${input.fromYear+1}-01-01`;
  const cutoff = `${input.fromYear}-12-31`;
  const expires = `${input.fromYear+1}-${policy.carryoverExpiry || ''}`;
  date(expires);
  require(today >= effective && today <= expires && integer(policy.carryoverLimitMinutes,1,1_000_000),
    'carryover_unavailable',409);
  require(!s.grants.some(g => g.employee===input.employee && g.type===input.type &&
    g.kind==='carryover' && g.reference===reference),'carryover_exists',409);
  const used = allocationsInUse(s);
  const sources = s.grants.filter(g => g.employee===input.employee && g.type===input.type &&
    g.entitlementYear===input.fromYear && g.effective<=cutoff && g.expires>=cutoff).sort(byExpiry);
  const sourceIds = new Set(sources.map(lot=>lot.id));
  require(!s.requests.some(r=>r.state==='pending'&&r.reserve.some(a=>sourceIds.has(a.lotId))),
    'carryover_pending',409);
  let left = policy.carryoverLimitMinutes;
  const allocations = [];
  for (const lot of sources) {
    const minutes = Math.max(0,Math.min(left,lot.minutes-(used.get(lot.id)||0)));
    if (minutes) allocations.push({ lotId:lot.id, minutes });
    left -= minutes;
  }
  require(allocations.length,'carryover_unavailable',409);
  const lot = { id:randomUUID(), employee:input.employee, type:input.type, kind:'carryover', reference,
    effective,expires,minutes:total(allocations),entitlementYear:input.fromYear+1,policyRevision:policy.revision };
  s.grants.push(lot);
  s.transfers.push({ lotId:lot.id, allocations });
  s.journal.push({ id:randomUUID(),lotId:lot.id, employee:input.employee, actor, today, action:'carryover', minutes:lot.minutes });
  return lot;
}

export function apply(s, actor, action, input, today) {
  member(s,actor);
  date(today);
  if (action === 'grant' || action === 'accrual') return addGrant(s,input,actor,today,action);
  if (action === 'carryover') return carry(s,input,actor,today);
  if (action === 'draft') {
    const policy = typeFor(s,input.type);
    const selection = parseSelection(input.selection, policy);
    const original = input.parentId ? activeRequest(s,{requestId:input.parentId},actor,'own') : null;
    if (original) require(original.state==='approved' && original.type===input.type,'invalid_parent',409);
    const r = { id:randomUUID(), employee:actor,type:input.type,selection,
      parentId:original?.id || null, state:'draft',version:0,slots:[],allocations:[],reserve:[] };
    s.requests.push(r);
    return mutate(s,r,'draft',actor,today);
  }
  const own = ['submit','withdraw','requestCancel'].includes(action);
  const r = activeRequest(s,input,actor,own?'own':'review');
  requireVersion(r,input);
  if (action === 'submit') {
    require(r.state==='draft','invalid_state',409);
    const original = r.parentId ? requestById(s,r.parentId) : null;
    if (original) {
      require(original.state==='approved','invalid_parent',409);
      noChangePending(s,original.id,r.id);
    }
    require(member(s,actor).approvers?.some(id=>id!==actor && get(s.employees,id)?.active === true),
      'reviewer_unregistered',409);
    Object.assign(r,plan(s,actor,r.type,r.selection,original,r.id));
    return mutate(s,r,'pending',actor,today);
  }
  if (action === 'withdraw') {
    require(r.state==='draft' || r.state==='pending','invalid_state',409);
    return mutate(s,r,'withdrawn',actor,today);
  }
  if (action === 'requestCancel') {
    require(r.state==='approved','invalid_state',409);
    noChangePending(s,r.id);
    return mutate(s,r,'cancel_pending',actor,today);
  }
  if (r.state==='cancel_pending') {
    require(action==='approve' || action==='reject','invalid_state',409);
    return mutate(s,r, action==='approve'?'cancelled':'approved',actor,today);
  }
  require(r.state==='pending','invalid_state',409);
  if (action==='reject' || action==='return') return mutate(s,r,action==='reject'?'rejected':'draft',actor,today);
  require(action==='approve','invalid_action');
  const schedule = get(s.schedules,r.employee);
  const policy = typeFor(s,r.type);
  require(schedule?.revision===r.scheduleRevision && policy.revision===r.policyRevision,
    'reconfirmation_required',409);
  if (r.parentId) {
    const original = requestById(s,r.parentId);
    require(original.state==='approved','invalid_parent',409);
    mutate(s,original,'superseded',actor,today);
  }
  return mutate(s,r,'approved',actor,today);
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value==='object') return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
  return value;
}
export function execute(s, actor, action, input, idempotencyKey, today) {
  member(s,actor);
  require(key(idempotencyKey),'idempotency_key_required');
  const digest=createHash('sha256').update(JSON.stringify(canonical([action,input]))).digest('hex');
  const old=s.receipts.find(r=>r.actor===actor&&r.key===idempotencyKey);
  if (old) {
    require(old.digest===digest,'idempotency_conflict',409);
    return { replayed:true,result:structuredClone(old.result) };
  }
  const result=apply(s,actor,action,input,today);
  s.receipts.push({actor,key:idempotencyKey,digest,result:structuredClone(result)});
  return { replayed:false,result };
}

function balances(s,id,today) {
  const reserved=sumMap(s.requests.filter(r=>r.employee===id&&r.state==='pending').flatMap(r=>r.reserve),'lotId');
  const debits=sumMap(s.requests.filter(r=>r.employee===id&&APPROVED.has(r.state)).flatMap(r=>r.allocations)
    .concat(s.transfers.flatMap(t=>t.allocations)),'lotId');
  return Object.entries(s.types).filter(([,p])=>p.debit).map(([type,policy])=>{
    const valid=s.grants.filter(g=>g.employee===id&&g.type===type&&g.effective<=today&&today<=g.expires);
    const confirmed=valid.reduce((n,g)=>n+g.minutes-(debits.get(g.id)||0),0);
    const held=valid.reduce((n,g)=>n+(reserved.get(g.id)||0),0);
    return {type,registered:valid.length>0,confirmedMinutes:valid.length?confirmed:null,
      reservedMinutes:valid.length?held:null,availableMinutes:valid.length?confirmed-held:null,dayMinutes:policy.dayMinutes};
  });
}

function projection(s, subject, start, end) {
  const from=date(start), to=date(end);
  require(to>=from && (to-from)/DAY<93,'invalid_range');
  return s.requests.filter(r=>APPROVED.has(r.state)&&subject(r.employee)).flatMap(r=>r.slots
    .filter(slot=>slot.day>=start&&slot.day<=end)
    .map(slot=>({requestId:r.id,employee:r.employee,day:slot.day,startMinute:slot.start,endMinute:slot.end,
      timeZone:r.timeZone,version:r.version})));
}
// Host-only projection for the authenticated and scoped Attendance reader.
export function readApprovedAbsences(s, employeeId, from, to) {
  member(s,employeeId);
  return projection(s,id=>id===employeeId,from,to);
}
export function read(s,actor,mode,input,today) {
  const me=member(s,actor);
  if (mode==='preview') {
    const original=input.parentId?activeRequest(s,{requestId:input.parentId},actor,'own'):null;
    if (original) require(original.state==='approved'&&original.type===input.type,'invalid_parent',409);
    const p=plan(s,actor,input.type,input.selection,original);
    const {slots,minutes,dayMinutes,reserve,scheduleRevision}=p;
    const remainingByYear=Object.fromEntries([...new Set(slots.map(slot=>year(slot.day)))].map(y=>{
      const lastDay=slots.filter(slot=>year(slot.day)===y).at(-1).day;
      const balance=balances(s,actor,lastDay).find(b=>b.type===input.type);
      const activeLots=new Set(s.grants.filter(lot=>lot.employee===actor && lot.type===input.type &&
        lot.effective<=lastDay && lastDay<=lot.expires).map(lot=>lot.id));
      const pending=reserve.filter(item=>activeLots.has(item.lotId));
      return [y,balance?.availableMinutes==null?null:balance.availableMinutes-total(pending)];
    }));
    return {slots,minutes,dayMinutes,reserveMinutes:total(reserve),remainingByYear,scheduleRevision,
      approvers:me.approvers?.filter(id=>id!==actor&&get(s.employees,id)?.active===true)||[]};
  }
  if (mode==='review') return s.requests.filter(r=>r.employee!==actor && ['pending','cancel_pending'].includes(r.state) &&
    get(s.employees,r.employee)?.active===true && s.employees[r.employee].approvers?.includes(actor))
    .map(({allocations,reserve,...reviewable})=>reviewable);
  if (mode==='team') {
    require(me.team || me.admin,'forbidden',403);
    return projection(s,id=>me.admin===true || (get(s.employees,id)?.active===true && s.employees[id].team===me.team),input.from,input.to);
  }
  if (mode==='admin') {
    require(me.admin===true,'forbidden',403);
    member(s,input.employee);
    return { balances:balances(s,input.employee,today),
      grants:s.grants.filter(g=>g.employee===input.employee),
      journal:s.journal.filter(e=>e.employee===input.employee) };
  }
  require(mode==='self','invalid_action');
  return { actor, today, admin:me.admin===true, balances:balances(s,actor,today),
    types:Object.entries(s.types).map(([id,p])=>({id,units:p.units,debit:p.debit})),
    requests:s.requests.filter(r=>r.employee===actor) };
}
