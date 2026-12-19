import { addDays, midnight, netMinutes, validDate } from './time.mjs';
import { check, safeId } from './settings.mjs';
import { all } from './query.mjs';

export function reportFilters(params, today, defaultDays = 0) {
  const from = params.get('from') ?? addDays(today, -defaultDays);
  const to = params.get('to') ?? today;
  const location = params.get('location') || null;
  const status = params.get('status') || null;
  const employee = params.get('employee') || null;
  const anomalyParam = params.get('anomalies');
  const anomalies = anomalyParam === '1';
  check((anomalyParam === null || anomalyParam === '0' || anomalyParam === '1') &&
    (!employee || safeId(employee)) && validDate(from) && validDate(to) && from <= to && Date.parse(to) - Date.parse(from) <= 30 * 86400000 &&
    (!location || safeId(location)) && (!status || [
      'open', 'closed', 'missing_in', 'missing_out', 'missing_both', 'off', 'scheduled', 'review', 'unassigned', 'corrected'
    ].includes(status)));
  return { from, to, location, employee, status, anomalies };
}

export function statusMatches(segment, status) {
  return !status || status === segment.state || status === 'review' && segment.reasons.length > 0 ||
    status === 'unassigned' && segment.reasons.includes('unassigned') || status === 'corrected' && segment.corrected;
}
const placeMatches = (row, location) => !location || row.startLocation?.id === location || row.endLocation?.id === location ||
  row.schedule?.locations.some(site => site.id === location);

export function attendanceReports(segments, settings) {
  function* daily(people, filters, now, visible) {
    const rows = [];
    for (const person of people) {
      if (filters.employee && filters.employee !== person.id) continue;
      const stored = yield* all(`SELECT * FROM dice_attendance.attendance_segments WHERE employee=? AND work_date<=?
        ORDER BY work_date,rowid`, person.id, filters.to);
      const records = [];
      const scopedOut = new Set();
      for (const segment of stored) {
        if (visible(segment, person)) records.push(yield* segments.project(segment, now));
        else scopedOut.add(segment.work_date);
      }
      const slices = yield* all(`SELECT d.segment,d.day,d.started_at,d.ended_at FROM dice_attendance.attendance_day_slices d
        JOIN dice_attendance.attendance_segments s ON s.id=d.segment AND s.slice_revision=d.revision
        WHERE s.employee=? AND d.day BETWEEN ? AND ?`, person.id, filters.from, filters.to);
      for (let date = filters.from; date <= filters.to; date = addDays(date, 1)) {
        const from = midnight(date);
        const to = midnight(addDays(date, 1));
        const previous = addDays(date, -1);
        const applies = (row, day) => row.date === day || (row.effectiveIn && Date.parse(row.effectiveIn) < to &&
          Date.parse(row.effectiveOut ?? row.schedule?.end ?? '') > from);
        const touching = records.filter(row => applies(row, date));
        const anchored = touching.filter(row => row.date === date);
        // A transfer does not expose the former department's records as report rows.
        if (!touching.length && scopedOut.has(date)) continue;
        if (filters.location && touching.length && !touching.some(row => placeMatches(row, filters.location))) continue;
        const plans = new Map();
        for (const day of [previous, date]) {
          const captured = records.filter(row => row.date === day);
          const add = plan => {
            if (plan && (day === date || plan.workday && Date.parse(plan.end) > from)) {
              plans.set(day + '/' + plan.revision, plan);
            }
          };
          if (captured.length) {
            for (const row of captured) add(row.schedule);
          } else if (!scopedOut.has(day)) {
            add(yield* settings.schedule(person.id, day));
          }
        }
        const windows = [...plans.values()].filter(plan => plan.workday && Date.parse(plan.start) < to && Date.parse(plan.end) > from);
        const stops = windows.map(plan => plan.breaks).flat();
        const included = new Set(touching.map(row => row.id));
        const work = slices.filter(slice => slice.day === date && included.has(slice.segment))
          .map(slice => [slice.started_at, slice.ended_at]);
        work.push(...touching.filter(row => row.provisionalTime && row.minutes !== null)
          .map(row => [row.effectiveIn, row.effectiveOut]));
        const incomplete = touching.some(row => row.minutes === null);
        const missingScheduled = windows.some(plan => Date.parse(plan.end) <= Date.parse(now) &&
          !touching.some(row => row.date === plan.date));
        const hasBaseline = plans.size > 0 && !anchored.some(row => !row.schedule);
        if (filters.location && !touching.length &&
          ![...plans.values()].some(plan => plan.locations.some(site => site.id === filters.location))) continue;
        const reasons = [...new Set(touching.flatMap(row => row.reasons))];
        if (missingScheduled && !reasons.includes('missing_both')) reasons.push('missing_both');
        if (!hasBaseline && !reasons.includes('unassigned')) reasons.push('unassigned');
        const planned = hasBaseline ? netMinutes(windows.map(plan => [plan.start, plan.end]), stops, date) : null;
        const actual = incomplete || missingScheduled || (!touching.length && planned !== 0)
          ? null : netMinutes(work, touching.flatMap(record => record.schedule?.breaks ?? []), date);
        const dayScheduled = windows.some(plan => plan.date === date);
        const relevant = anchored.length || dayScheduled ? anchored : touching;
        const state = relevant.find(row => row.state.startsWith('missing_'))?.state ??
          (missingScheduled ? 'missing_both' : relevant.some(row => row.open) ? 'open' :
            relevant.length ? 'closed' : planned === 0 ? 'off' : planned === null ? 'unassigned' : 'scheduled');
        const provisionalTime = touching.some(item => item.provisionalTime);
        const confirmedMinutes = provisionalTime ? null : actual;
        const row = {
          employee: person.id, name: person.name, date, state, reasons, plannedMinutes: planned, actualMinutes: actual,
          confirmedMinutes, provisionalTime,
          difference: confirmedMinutes === null || planned === null || !relevant.length ? null : confirmedMinutes - planned,
          corrected: touching.some(item => item.corrected),
          segmentIds: touching.map(item => item.id),
          locations: [...new Set(touching.flatMap(item => [item.startLocation?.name, item.endLocation?.name])
            .concat(windows.flatMap(plan => plan.locations.map(site => site.name))).filter(Boolean))],
          rawIn: touching.map(item => item.rawIn?.recorded_at).filter(Boolean),
          rawOut: touching.map(item => item.rawOut?.recorded_at).filter(Boolean),
          effectiveIn: touching.filter(item => !item.provisionalTime).map(item => item.effectiveIn).filter(Boolean),
          effectiveOut: touching.filter(item => !item.provisionalTime).map(item => item.effectiveOut).filter(Boolean),
          versions: touching.map(item => item.revision),
          scheduleVersions: [...new Set([...plans.values()].map(plan => plan.revision))],
          locationOptions: [...new Map([...plans.values()].flatMap(plan => plan.locations.map(site => [site.id, site.name])))]
            .map(([id, name]) => ({ id, name }))
        };
        if (statusMatches(row, filters.status) && (!filters.anomalies || row.reasons.length > 0)) rows.push(row);
      }
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date) || a.employee.localeCompare(b.employee));
  }
  return { daily };
}

const csvFields = ['employee', 'date', 'locations', 'rawIn', 'rawOut', 'effectiveIn', 'effectiveOut',
  'plannedMinutes', 'actualMinutes', 'difference', 'state', 'reasons', 'versions', 'scheduleVersions'];
function csvCell(value) {
  let text = Array.isArray(value) ? value.join(' | ') : String(value ?? '');
  if (typeof value !== 'number' && /^[\s]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function dailyCsv(rows, filters) {
  const fields = ['recordType', 'scopeFrom', 'scopeTo', 'scopeLocation', 'scopeEmployee', 'scopeStatus', 'scopeAnomalies', 'scopeRowCount', ...csvFields];
  const scope = ['selection', filters.from, filters.to, filters.location, filters.employee, filters.status,
    filters.anomalies ? 'true' : 'false', rows.length, ...csvFields.map(() => '')];
  const values = rows.length ? rows.map(row => ['attendance', filters.from, filters.to, filters.location, filters.employee,
    filters.status, filters.anomalies ? 'true' : 'false', rows.length, ...csvFields.map(key =>
      key === 'actualMinutes' && row.provisionalTime ? null : row[key])]) : [scope];
  return [fields.join(','), ...values.map(row => row.map(csvCell).join(','))].join('\r\n') + '\r\n';
}
