import { attendanceTransaction, migrateAttendance } from './schema.mjs';
import { attendanceSettings, check, decode, fail, fields, safeId } from './settings.mjs';
import { attendanceSegments } from './segments.mjs';
import { attendanceReports, dailyCsv, reportFilters, statusMatches } from './reports.mjs';
import { iso, siteZone, validDate, workDate } from './time.mjs';
import { all, get, run, sqliteQueries } from './query.mjs';

export const attendancePrefix = '/api/workplace/attendance';

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}

export function createAttendance(db, { configurators = [], clock = Date.now } = {}) {
  if (!Array.isArray(configurators) || !configurators.every(safeId) || typeof clock !== 'function') {
    throw Error('Invalid Attendance fixture options');
  }
  migrateAttendance(db);
  const domain = attendanceWorkflow({ configurators: new Set(configurators), clock });
  return {
    handle(actor, method, url, input) {
      const dispatch = () => sqliteQueries(db, domain.dispatch(actor, method, url, input));
      return attendanceWrite(method, url) ? attendanceTransaction(db, dispatch) : dispatch();
    }
  };
}

export const attendanceWrite = (method, url) => method === 'POST' && url.pathname !== attendancePrefix + '/settings/preview';

export function attendanceWorkflow({ configurators, accounts, clock = Date.now }) {
  const settings = attendanceSettings(configurators, accounts);
  const segments = attendanceSegments(settings);
  const reports = attendanceReports(segments, settings);

  function* admitted(actor) {
    return Number((yield* settings.employee(actor))?.enabled) === 1;
  }

  function* dispatch(actor, method, url, input) {
    const subject = yield* settings.employee(actor);
    check(Number(subject?.enabled) === 1, 'forbidden', 403);
    const now = iso(clock());
    const today = workDate(now);
    const path = url.pathname.slice(attendancePrefix.length) || '/';
    function inCapturedScope(row, employee) {
      return row.department && employee.department === row.department;
    }
    function* authorize(row, action, replay = false) {
      if (action === 'withdraw') check(row.employee === actor, 'forbidden', 403);
      else {
        const employee = yield* settings.employee(row.employee);
        const pendingTransfer = action !== 'confirm' && (replay || (yield* segments.pending(row.id)));
        check(row.employee !== actor && Number(employee?.enabled) === 1 &&
          (inCapturedScope(row, employee) || pendingTransfer) &&
          (yield* settings.reviewerFor(employee, today)) === actor, 'forbidden', 403);
      }
    }

    if (method === 'GET') {
      const scopes = new Map(yield* settings.reviewerScopes(actor, today));
      const roles = [...scopes.values()];
      const canReview = roles.some(role => role.reviewers.includes(actor) || role.operators.includes(actor));
      const canExport = roles.some(role => role.exporters.includes(actor));
      const canDaily = canExport || roles.some(role => role.reviewers.includes(actor));
      function* reviewEmployee(employee) {
        const role = scopes.get(employee.department);
        return !!(role?.reviewers.includes(actor) ||
          role?.operators.includes(actor) && !(yield* settings.reviewerFor(employee, today)));
      }
      function* reviewRow(row, employee) {
        if (Number(employee?.enabled) !== 1) return false;
        if (inCapturedScope(row, employee)) return yield* reviewEmployee(employee);
        return !!(yield* segments.pending(row.id)) && (yield* settings.reviewerFor(employee, today)) === actor;
      }
      if (path === '/' || path === '/today') {
        const record = yield* segments.openFor(actor);
        const shift = yield* settings.newShift(actor, today, now);
        const open = record ? yield* segments.project(record, now) : null;
        const sameShift = open && (record.work_date === shift.date ||
          (yield* settings.overnightContinues(open.schedule, actor, today, now)));
        const todayRecords = [];
        for (const row of yield* segments.onDay(actor, shift.date)) todayRecords.push(yield* segments.project(row, now));
        const current = sameShift ? open : null;
        const last = current ?? todayRecords[0] ?? null;
        const places = yield* settings.locations(current?.date ?? shift.date, actor);
        const available = new Map(places.map(place => [place.id, place]));
        const currentLocation = current?.currentLocation;
        if (currentLocation) available.set(currentLocation.id, currentLocation);
        return {
          employee: { id: subject.id, name: subject.name, department: subject.department },
          canReview, canDaily, canExport, canConfigure: configurators.has(actor), zone: siteZone, serverAt: now, today,
          workDate: shift.date, schedule: current ? current.schedule : shift.schedule,
          current, last, previousMissing: !sameShift && open?.state === 'missing_out' ? { id: open.id, date: open.date } : null,
          locations: [...available.values()],
          next: current ? 'out' : todayRecords.some(row => row.effectiveIn && row.state === 'closed') ? 'additional_in' : 'in',
          reviewer: yield* settings.reviewerFor(subject, today)
        };
      }
      if (path === '/settings') {
        const date = url.searchParams.get('date') ?? today;
        check(validDate(date));
        return yield* settings.settingsView(actor, date);
      }
      const detail = path.match(/^\/segments\/([a-zA-Z0-9_-]+)$/);
      if (detail) {
        const row = yield* segments.byId(detail[1]);
        check(row, 'forbidden', 403);
        const employee = row.employee === actor ? subject : yield* settings.employee(row.employee);
        check(row.employee === actor || (yield* reviewRow(row, employee)), 'forbidden', 403);
        const view = yield* segments.project(row, now, true);
        return { ...view, name: employee.name, own: row.employee === actor,
          canDecide: row.employee !== actor && view.reviewer === actor };
      }
      if (path === '/mine' || path === '/review' || path === '/daily' || path === '/daily.csv') {
        const own = path === '/mine';
        const exporting = path === '/daily.csv';
        const daily = path === '/daily' || exporting;
        check(own || (exporting ? canExport : daily ? canDaily : canReview), 'forbidden', 403);
        const filters = reportFilters(url.searchParams, today, daily ? 0 : 6);
        const people = [];
        if (own) people.push(subject);
        else for (const person of yield* settings.activePeople()) {
          const role = scopes.get(person.department);
          const permitted = daily ? role?.exporters.includes(actor) || !exporting && role?.reviewers.includes(actor) :
            yield* reviewEmployee({ ...person, enabled: 1 });
          if (permitted) people.push({ ...person, enabled: 1 });
        }
        const reportVisibility = own ? row => row.employee === actor : inCapturedScope;
        if (daily) {
          if (filters.employee) check(people.some(person => person.id === filters.employee), 'forbidden', 403);
          const facets = yield* reports.daily(people, { ...filters, location: null, employee: null, status: null, anomalies: false }, now, reportVisibility);
          const locationOptions = [...new Map(facets.flatMap(row => row.locationOptions).map(place => [place.id, place])).values()]
            .sort((a, b) => a.name.localeCompare(b.name));
          if (filters.location) check(locationOptions.some(place => place.id === filters.location), 'forbidden', 403);
          const rows = yield* reports.daily(people, filters, now, reportVisibility);
          return exporting ? { csv: dailyCsv(rows, filters), date: filters.from } : {
            rows: rows.map(({ locationOptions: _locationOptions, ...row }) => row),
            people: people.map(({ id, name }) => ({ id, name })), locationOptions
          };
        }
        const items = [];
        for (const person of people) {
          const rows = yield* all(`SELECT * FROM dice_attendance.attendance_segments
            WHERE employee=? AND work_date BETWEEN ? AND ? ORDER BY work_date DESC,rowid DESC`, person.id, filters.from, filters.to);
          for (const row of rows) {
            if (!own && !(yield* reviewRow(row, person))) continue;
            const view = yield* segments.project(row, now);
            if (statusMatches(view, filters.status) && (!filters.location ||
              view.startLocation?.id === filters.location || view.endLocation?.id === filters.location ||
              view.schedule?.locations.some(site => site.id === filters.location))) items.push({ ...view, name: person.name });
          }
        }
        const dailyRows = yield* reports.daily(people, { ...filters, status: null }, now, reportVisibility);
        const missing = dailyRows.filter(row => row.state === 'missing_both' && row.segmentIds.length === 0)
          .filter(row => statusMatches(row, filters.status));
        return { items, missing, ...(own ? { days: dailyRows.filter(row => statusMatches(row, filters.status)) } : {}) };
      }
      throw fail(404, 'not_found');
    }

    check(method === 'POST', 'method_not_allowed', 405);
    if (path === '/settings/preview') {
      fields(input, ['kind', 'target', 'effectiveFrom', 'baseRevision', 'value']);
      return yield* settings.validateChange(actor, input, today);
    }
    const decision = path.match(/^\/(corrections|segments)\/([a-zA-Z0-9_-]+)\/(decision|confirm)$/);
    const keys = {
      '/punch': ['kind', 'deviceAt', 'deviceZone', 'temporaryId', 'locationId'],
      '/location-exceptions': ['name'],
      '/corrections': ['segmentId', 'date', 'baseRevision', 'reason', 'proposedIn', 'proposedOut'],
      '/settings': ['kind', 'target', 'effectiveFrom', 'baseRevision', 'value']
    }[path];
    check(keys || decision, 'not_found', 404);
    fields(input, ['requestId', ...(keys ?? ['action', 'reason', 'baseRevision'])]);
    const { requestId, ...data } = input;
    check(safeId(requestId));
    const prior = yield* get('SELECT payload,result FROM dice_attendance.attendance_receipts WHERE actor=? AND request_id=?', actor, requestId);
    const payload = JSON.stringify(canonical([path, data]));
    if (path === '/settings') yield* settings.settingsAccess(actor);
    if (decision) {
      const [, resource, id, action] = decision;
      const confirming = action === 'confirm';
      check(confirming === (resource === 'segments') && confirming === (data.action === 'confirm'));
      const target = confirming ? yield* segments.byId(id) : yield* get(
        'SELECT s.* FROM dice_attendance.attendance_segments s JOIN dice_attendance.attendance_requests r ON r.segment=s.id WHERE r.id=?', id);
      check(target, 'forbidden', 403);
      yield* authorize(target, data.action, prior?.payload === payload);
    }
    if (path === '/corrections' && data.segmentId) check((yield* segments.byId(data.segmentId))?.employee === actor, 'forbidden', 403);
    if (prior) {
      check(prior.payload === payload, 'idempotency_conflict', 409);
      return decode(prior.result);
    }
    let outcome;
    if (path === '/punch') outcome = yield* segments.punch(subject, data, now);
    else if (path === '/location-exceptions') outcome = yield* settings.declare(actor, data, now);
    else if (path === '/corrections') outcome = yield* segments.requestCorrection(subject, data, now);
    else if (path === '/settings') outcome = yield* settings.save(actor, data, now);
    else outcome = yield* segments.decide(actor, decision[2], data, now, authorize);
    const result = { requestId, ...outcome };
    yield* run('INSERT INTO dice_attendance.attendance_receipts VALUES(?,?,?,?)', actor, requestId, payload, JSON.stringify(result));
    return result;
  }
  return { admitted, dispatch };
}
