import { randomUUID } from 'node:crypto';
import { all, get, run } from './query.mjs';
import { addDays, scheduleWindow, siteZone, validDate, workDate } from './time.mjs';

export const fail = (status, message) => Object.assign(Error(message), { status });
export const check = (valid, message = 'invalid_request', status = 400) => {
  if (!valid) throw fail(status, message);
};
export const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value);
export const ownReason = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 1000;
export const decode = value => typeof value === 'string' ? JSON.parse(value) : value ?? null;
export function fields(object, keys) {
  check(object && !Array.isArray(object) && typeof object === 'object' &&
    Object.keys(object).every(key => keys.includes(key)));
}

function* planValue(value, locations) {
  fields(value, ['workday', 'weekdays', 'start', 'end', 'breaks', 'locations', 'holidays', 'zone']);
  const { workday = true, weekdays = [], start, end, breaks = [], locations: assigned = [], holidays = [], zone = siteZone } = value;
  check(typeof workday === 'boolean' && zone === siteZone && Array.isArray(weekdays) &&
    weekdays.every(d => Number.isInteger(d) && d >= 0 && d <= 6) && Array.isArray(holidays) &&
    holidays.length <= 366 && holidays.every(validDate) && Array.isArray(assigned) && assigned.length <= 20 &&
    assigned.every(safeId));
  for (const id of assigned) check(yield* locations(id));
  if (!workday) return { workday, weekdays, start: null, end: null, breaks: [], locations: assigned, holidays, zone };
  check(Number.isInteger(start) && start >= 0 && start < 1440 &&
    Number.isInteger(end) && end > start && end <= start + 1440 &&
    Array.isArray(breaks) && breaks.length <= 24 && breaks.every(pair =>
      Array.isArray(pair) && pair.length === 2 && pair.every(Number.isInteger) &&
      start <= pair[0] && pair[0] < pair[1] && pair[1] <= end));
  return { workday, weekdays, start, end, breaks, locations: [...new Set(assigned)], holidays, zone };
}

export function attendanceSettings(configurators, accounts) {
  const accountArgs = accounts ? [...accounts] : [];
  const accountFilter = accounts ? ' AND p.user_id IN (' + accountArgs.map(() => '?').join(',') + ')' : '';
  function* employee(id) {
    if (accounts && !accounts.has(id)) return null;
    return yield* get(`SELECT u.id,u.name,p.department_id AS department,p.enabled
      FROM public.users u JOIN public.employee_profiles p ON p.user_id=u.id WHERE u.id=?`, id);
  }
  function* activePeople() {
    return yield* all(`SELECT u.id,u.name,p.department_id AS department
      FROM public.users u JOIN public.employee_profiles p ON p.user_id=u.id WHERE p.enabled=1${accountFilter} ORDER BY u.name,u.id`, ...accountArgs);
  }
  function* departments() {
    if (!accounts) return yield* all('SELECT id,name FROM public.departments ORDER BY name');
    return yield* all(`SELECT DISTINCT d.id,d.name FROM public.departments d
      JOIN public.employee_profiles p ON p.department_id=d.id WHERE p.enabled=1${accountFilter} ORDER BY d.name,d.id`, ...accountArgs);
  }
  function* effective(kind, key, date) {
    return yield* get(`SELECT * FROM dice_attendance.attendance_settings
      WHERE kind=? AND target=? AND effective_from<=? ORDER BY effective_from DESC,revision DESC LIMIT 1`, kind, key, date);
  }
  function* latest(kind, key) {
    return yield* get(`SELECT * FROM dice_attendance.attendance_settings
      WHERE kind=? AND target=? ORDER BY revision DESC LIMIT 1`, kind, key);
  }
  function* location(id, date) {
    const row = yield* effective('location', id, date);
    const value = decode(row?.value);
    return value?.active ? { id, name: value.name, revision: row.revision } : null;
  }
  const declaredPlace = row => row ? { id: row.id, name: row.name, declared: true } : null;
  function* employeePlace(actor, id, date) {
    return (yield* location(id, date)) ?? declaredPlace(yield* get(
      'SELECT id,name FROM dice_attendance.attendance_declared_locations WHERE id=? AND employee=?', id, actor));
  }
  function* locations(date, actor) {
    const places = [];
    for (const { target } of yield* all("SELECT DISTINCT target FROM dice_attendance.attendance_settings WHERE kind='location' ORDER BY target")) {
      const place = yield* location(target, date);
      if (place) places.push(place);
    }
    return places.concat((yield* all('SELECT id,name FROM dice_attendance.attendance_declared_locations WHERE employee=? ORDER BY declared_at DESC LIMIT 20', actor))
      .map(declaredPlace));
  }
  function* declare(actor, { name }, now) {
    check(ownReason(name) && name.trim().length <= 100);
    const label = name.trim();
    const known = yield* get('SELECT id,name FROM dice_attendance.attendance_declared_locations WHERE employee=? AND name=?', actor, label);
    if (known) return declaredPlace(known);
    const id = 'declared-' + randomUUID();
    yield* run('INSERT INTO dice_attendance.attendance_declared_locations VALUES(?,?,?,?)', id, actor, label, now);
    return { id, name: label, declared: true };
  }
  function* schedule(id, date) {
    const override = yield* effective('override', id + '/' + date, date);
    const row = override ?? (yield* effective('schedule', id, date));
    if (!row) return null;
    const plan = decode(row.value);
    // A date-specific override is the final, explicit decision for this employee/day.
    // Otherwise derive the base assignment's workday from its weekday and holiday rules.
    if (override) plan.workday = plan.workday === true;
    else {
      const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
      plan.workday = plan.workday && plan.weekdays.includes(weekday) && !plan.holidays.includes(date);
    }
    if (!plan.workday) plan.breaks = [];
    const assigned = [];
    for (const id of plan.locations) {
      const place = yield* location(id, date);
      if (place) assigned.push(place);
    }
    plan.locations = assigned;
    return scheduleWindow(date, plan, row.revision);
  }
  function* reviewerIds(department, date) {
    const row = department ? yield* effective('reviewers', department, date) : null;
    const value = decode(row?.value);
    const active = function* (ids) {
      const result = [];
      for (const id of ids.filter(Boolean)) {
        const person = yield* employee(id);
        const granted = Object.hasOwn(value?.memberDepartments ?? {}, id) ? value.memberDepartments[id] : department;
        if (Number(person?.enabled) === 1 && person.department === granted) result.push(id);
      }
      return result;
    };
    return {
      reviewers: yield* active([value?.primary, value?.alternate]),
      operators: yield* active(value?.operators ?? []),
      exporters: yield* active(value?.exporters ?? [])
    };
  }
  function* reviewerScopes(actor, date) {
    const scopes = [];
    for (const { target } of yield* all("SELECT DISTINCT target FROM dice_attendance.attendance_settings WHERE kind='reviewers'")) {
      const roles = yield* reviewerIds(target, date);
      if (Object.values(roles).some(ids => ids.includes(actor))) scopes.push([target, roles]);
    }
    return scopes;
  }
  function* reviewerFor(subject, date) {
    return (yield* reviewerIds(subject.department, date)).reviewers.find(id => id !== subject.id) ?? null;
  }
  function* settingsAccess(actor) {
    check(configurators.has(actor) && Number((yield* employee(actor))?.enabled) === 1, 'forbidden', 403);
  }
  function scopedValue(kind, stored) {
    const value = decode(stored);
    if (!accounts || kind !== 'reviewers' || !value) return value;
    return {
      primary: accounts.has(value.primary) ? value.primary : null,
      alternate: accounts.has(value.alternate) ? value.alternate : null,
      operators: value.operators.filter(id => accounts.has(id)),
      exporters: value.exporters.filter(id => accounts.has(id))
    };
  }
  function* settingsView(actor, date) {
    yield* settingsAccess(actor);
    check(validDate(date));
    const teams = yield* departments();
    const employees = yield* activePeople();
    const teamIds = new Set(teams.map(team => team.id));
    const versions = yield* all('SELECT * FROM dice_attendance.attendance_settings ORDER BY revision DESC');
    let employeesMissingSchedule = 0;
    for (const person of employees) if (!(yield* schedule(person.id, date))) employeesMissingSchedule++;
    let departmentsMissingReviewer = 0;
    for (const team of teams) if (!(yield* reviewerIds(team.id, date)).reviewers.length) departmentsMissingReviewer++;
    return {
      readiness: { date, employeesMissingSchedule, departmentsMissingReviewer },
      employees,
      departments: teams,
      versions: versions.filter(row => !accounts || row.kind === 'location' ||
        (row.kind === 'reviewers' ? teamIds.has(row.target) : accounts.has(row.target.split('/')[0])))
        .map(row => ({ ...row, actor: accounts && !accounts.has(row.actor) ? null : row.actor,
          value: scopedValue(row.kind, row.value) }))
    };
  }

  function* validateChange(actor, input, date) {
    yield* settingsAccess(actor);
    const { kind, target, effectiveFrom, baseRevision, value } = input;
    check(validDate(effectiveFrom) && effectiveFrom >= date && Number.isInteger(baseRevision) && baseRevision >= 0);
    let normalized;
    switch (kind) {
      case 'location':
        fields(value, ['name', 'active']);
        check(safeId(target) && !target.startsWith('declared-') &&
          ownReason(value.name) && value.name.trim().length <= 100 && typeof value.active === 'boolean');
        normalized = { name: value.name.trim(), active: value.active };
        break;
      case 'schedule':
        check(safeId(target) && Number((yield* employee(target))?.enabled) === 1);
        normalized = yield* planValue(value, id => location(id, effectiveFrom));
        break;
      case 'override': {
        const parts = typeof target === 'string' ? target.split('/') : [];
        const [id, day] = parts;
        check(parts.length === 2 && safeId(id) && Number((yield* employee(id))?.enabled) === 1 && validDate(day) && effectiveFrom === day);
        normalized = yield* planValue(value, site => location(site, day));
        break;
      }
      case 'reviewers': {
        fields(value, ['primary', 'alternate', 'operators', 'exporters']);
        const { primary = null, alternate = null, operators = [], exporters = [] } = value;
        check(safeId(target) && (yield* departments()).some(department => department.id === target) &&
          (!primary || primary !== alternate) && Array.isArray(operators) && Array.isArray(exporters) &&
          operators.length <= 30 && exporters.length <= 30 && operators.every(safeId) && exporters.every(safeId));
        const grants = [];
        for (const id of new Set([primary, alternate, ...operators, ...exporters].filter(id => id !== null))) {
          check(safeId(id));
          const member = yield* employee(id);
          check(Number(member?.enabled) === 1);
          grants.push([id, member.department]);
        }
        const memberDepartments = Object.fromEntries(grants);
        normalized = { primary, alternate, operators: [...new Set(operators)], exporters: [...new Set(exporters)], memberDepartments };
        break;
      }
      default:
        throw fail(400, 'invalid_request');
    }
    const prior = yield* latest(kind, target);
    check((prior?.revision ?? 0) === baseRevision, 'version_conflict', 409);
    const effectivePrior = yield* effective(kind, target, effectiveFrom);
    let affectedCount = 1;
    if (kind === 'reviewers') {
      affectedCount = (yield* activePeople()).filter(person => person.department === target).length;
    }
    if (kind === 'location') {
      affectedCount = 0;
      for (const { id } of yield* activePeople()) {
        const general = yield* effective('schedule', id, effectiveFrom);
        const override = yield* effective('override', id + '/' + effectiveFrom, effectiveFrom);
        if (decode(general?.value)?.locations.includes(target) || decode(override?.value)?.locations.includes(target)) affectedCount++;
      }
    }
    return { kind, target, effectiveFrom, prior: scopedValue(kind, effectivePrior?.value), value: normalized, affectedCount };
  }

  function* save(actor, input, now) {
    const change = yield* validateChange(actor, input, workDate(now));
    const row = yield* get(`INSERT INTO dice_attendance.attendance_settings(kind,target,effective_from,value,actor,recorded_at)
      VALUES(?,?,?,?,?,?) RETURNING revision`, change.kind, change.target, change.effectiveFrom, JSON.stringify(change.value), actor, now);
    return { ...change, revision: row.revision };
  }

  function* newShift(id, date, instant) {
    const previous = yield* schedule(id, addDays(date, -1));
    const current = yield* schedule(id, date);
    if (previous?.end > instant && workDate(previous.end) === date) {
      if (current?.start && current.start < previous.end) {
        return { date: previous.date, schedule: { ...previous, overlap: true } };
      }
      return { date: previous.date, schedule: previous };
    }
    return { date, schedule: current };
  }

  function* overnightContinues(previous, id, date, instant, checkout = false) {
    if (!previous?.end || previous.date >= date || workDate(previous.end) !== date) return false;
    const next = yield* schedule(id, date);
    // On a non-working day the completed overnight window must not
    // block a fresh check-in. A late explicit checkout can still target it.
    return instant < previous.end || (next?.start ? instant < next.start : checkout);
  }

  function* checkoutShift(id, date, instant) {
    const previous = yield* schedule(id, addDays(date, -1));
    return (yield* overnightContinues(previous, id, date, instant, true)) ? { date: previous.date, schedule: previous } :
      yield* newShift(id, date, instant);
  }

  return { employee, activePeople, employeePlace, locations, declare, schedule, newShift, checkoutShift, overnightContinues, reviewerScopes, reviewerFor,
    settingsView, settingsAccess, validateChange, save };
}
