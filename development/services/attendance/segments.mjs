import { randomUUID } from 'node:crypto';
import { addDays, atMinute, netMinutes, validInstant, workDate } from './time.mjs';
import { check, decode, ownReason, safeId } from './settings.mjs';

import { all, get, run } from './query.mjs';

export function attendanceSegments(settings) {
  const byId = function* (id) { return yield* get('SELECT * FROM dice_attendance.attendance_segments WHERE id=?', id); };
  const openFor = function* (id) { return yield* get("SELECT * FROM dice_attendance.attendance_segments WHERE employee=? AND state='open'", id); };
  const onDay = function* (id, date) { return yield* all('SELECT * FROM dice_attendance.attendance_segments WHERE employee=? AND work_date=? ORDER BY rowid DESC', id, date); };
  const eventById = function* (id) { return id ? yield* get('SELECT * FROM dice_attendance.attendance_punches WHERE id=?', id) : null; };
  const pending = function* (id) { return (yield* get('SELECT request FROM dice_attendance.attendance_pending WHERE segment=?', id))?.request ?? null; };

  function rawView(event) {
    return event && { ...event, delayed: !!event.delayed, location: decode(event.location) };
  }

  function* effectiveClocks(row) {
    const rawIn = rawView(yield* eventById(row.raw_in));
    const rawOut = rawView(yield* eventById(row.raw_out));
    const approval = row.approved && (yield* get(`SELECT r.*,d.actor AS reviewer,d.id AS decision_id,d.decided_at
      FROM dice_attendance.attendance_decisions d JOIN dice_attendance.attendance_requests r ON r.id=d.request WHERE d.id=?`, row.approved));
    const effectiveIn = approval?.proposed_in ?? rawIn?.recorded_at ?? null;
    const effectiveOut = approval?.proposed_out ?? rawOut?.recorded_at ?? null;
    return { rawIn, rawOut, approval, effectiveIn, effectiveOut };
  }

  function* saveSlices(id) {
    const row = yield* byId(id);
    const { effectiveIn: start, effectiveOut: end, approval, rawIn, rawOut } = yield* effectiveClocks(row);
    const unconfirmed = !approval && row.reviewed_revision !== row.revision && (rawIn?.delayed || rawOut?.delayed);
    if (!start || !end || end < start || unconfirmed) {
      if (row.slice_revision !== null) yield* run('UPDATE dice_attendance.attendance_segments SET slice_revision=NULL WHERE id=?', id);
      return;
    }
    const prior = yield* get(`SELECT min(started_at) AS start,max(ended_at) AS end FROM dice_attendance.attendance_day_slices
      WHERE segment=? AND revision=?`, id, row.slice_revision);
    if (prior.start === start && prior.end === end) return;
    let day = workDate(start);
    let left = start;
    do {
      const boundary = atMinute(addDays(day, 1), 0);
      const right = boundary < end ? boundary : end;
      yield* run('INSERT INTO dice_attendance.attendance_day_slices VALUES(?,?,?,?,?)', id, row.revision, day, left, right);
      day = addDays(day, 1);
      left = right;
    } while (left < end);
    yield* run('UPDATE dice_attendance.attendance_segments SET slice_revision=? WHERE id=?', row.revision, id);
  }

  function* project(row, now, details = false) {
    const schedule = decode(row.schedule);
    const startLocation = decode(row.start_location);
    const endLocation = decode(row.end_location);
    const { rawIn, rawOut, approval, effectiveIn, effectiveOut } = yield* effectiveClocks(row);
    const correctionId = yield* pending(row.id);
    const unresolved = row.reviewed_revision !== row.revision;
    const allPunches = (yield* all('SELECT * FROM dice_attendance.attendance_punches WHERE segment=? ORDER BY rowid', row.id)).map(rawView);
    const delayed = allPunches.some(event => event.delayed);
    const provisionalTime = !approval && unresolved && !!(rawIn?.delayed || rawOut?.delayed);
    const exception = allPunches.some(event => !schedule?.locations.some(site => site.id === event.location.id));
    const conflicts = {
      in: !!(approval && rawIn && rawIn.recorded_at !== effectiveIn && rawIn.id !== decode(approval.original).rawIn),
      out: !!(approval && rawOut && rawOut.recorded_at !== effectiveOut && rawOut.id !== decode(approval.original).rawOut)
    };
    // A scheduled end is not a clock-out deadline. Keep a same-day open
    // punch open until local midnight; overnight shifts keep their scheduled end.
    const boundary = atMinute(addDays(row.work_date, 1), 0);
    const cutoff = schedule?.end && schedule.end > boundary ? schedule.end : boundary;
    const lateMinutes = !provisionalTime && schedule?.workday && effectiveIn && rawIn?.kind !== 'additional_in'
      ? Math.max(0, Math.floor((Date.parse(effectiveIn) - Date.parse(schedule.start)) / 60000)) : null;
    const holidayWork = !!(schedule && !schedule.workday && effectiveIn);
    const state = row.state === 'open' && now >= cutoff ? 'missing_out' : row.state;
    const reasons = [];
    if (!schedule) reasons.push('unassigned');
    if (schedule?.overlap) reasons.push('overlapping_schedule');
    if (state.startsWith('missing_')) reasons.push(state);
    if (unresolved && delayed) reasons.push('delayed');
    if (unresolved && exception) reasons.push('location_exception');
    if (unresolved && (conflicts.in || conflicts.out)) reasons.push('clock_conflict');
    if (effectiveIn && effectiveOut && effectiveOut < effectiveIn) reasons.push('clock_order');
    if (correctionId) reasons.push('pending_correction');
    const minutes = effectiveIn && effectiveOut && effectiveOut >= effectiveIn
      ? netMinutes([[effectiveIn, effectiveOut]], schedule?.breaks ?? []) : null;
    const planned = schedule ? schedule.workday ? netMinutes([[schedule.start, schedule.end]], schedule.breaks) : 0 : null;
    const assignedReviewer = yield* settings.reviewerFor(correctionId ? yield* settings.employee(row.employee) :
      { id: row.employee, department: row.department }, workDate(now));
    const result = {
      id: row.id, employee: row.employee, date: row.work_date, schedule, startLocation, endLocation,
      currentLocation: allPunches.at(-1)?.location ?? startLocation,
      state, open: row.state === 'open', revision: row.revision, rawIn, rawOut, effectiveIn, effectiveOut,
      minutes, provisionalTime, plannedMinutes: planned, lateMinutes, holidayWork,
      difference: planned === null || minutes === null || provisionalTime ? null : minutes - planned,
      reasons, reviewer: assignedReviewer, pending: correctionId, corrected: !!approval,
      hasCorrection: !!(yield* get('SELECT 1 FROM dice_attendance.attendance_requests WHERE segment=? LIMIT 1', row.id)),
      confirmed: row.reviewed_revision !== null,
      processed: !!(yield* get("SELECT 1 FROM dice_attendance.attendance_decisions WHERE segment=? AND action<>'withdraw' LIMIT 1", row.id))
    };
    if (!details) return result;
    const history = (yield* all(`SELECT r.*,d.action,d.reason AS decision_reason,d.actor AS decided_by,d.decided_at
      FROM dice_attendance.attendance_requests r LEFT JOIN dice_attendance.attendance_decisions d ON d.request=r.id
      WHERE r.segment=? ORDER BY r.rowid DESC`, row.id)).map(item => ({ ...item, original: decode(item.original) }));
    const confirmations = yield* all("SELECT * FROM dice_attendance.attendance_decisions WHERE segment=? AND action='confirm' ORDER BY rowid DESC", row.id);
    const movements = [];
    let lastLocation = startLocation;
    for (const event of allPunches) {
      if (lastLocation && lastLocation.id !== event.location.id) {
        movements.push({ from: lastLocation, to: event.location, at: event.recorded_at, punch: event.id });
      }
      lastLocation = event.location;
    }
    return { ...result, history, confirmations, movements, punches: allPunches,
      slices: yield* all(`SELECT day,started_at,ended_at FROM dice_attendance.attendance_day_slices
        WHERE segment=? AND revision=? ORDER BY day`, row.id, row.slice_revision) };
  }

  function* selectTarget(actor, temporaryId) {
    const link = yield* get('SELECT segment FROM dice_attendance.attendance_correlations WHERE employee=? AND correlation=?', actor, temporaryId);
    const direct = yield* byId(link?.segment ?? temporaryId);
    return direct?.employee === actor ? direct : null;
  }

  function* create(subject, date, schedule, state, place) {
    const id = randomUUID();
    yield* run(`INSERT INTO dice_attendance.attendance_segments(id,employee,department,work_date,schedule,start_location,state,revision)
      VALUES(?,?,?,?,?,?,?,1)`, id, subject.id, subject.department, date, JSON.stringify(schedule),
    JSON.stringify(place), state);
    return yield* byId(id);
  }

  function* punch(subject, input, now) {
    const { kind, deviceAt, deviceZone, temporaryId, locationId } = input;
    check(['in', 'out', 'additional_in', 'move'].includes(kind) && validInstant(deviceAt) &&
      typeof deviceZone === 'string' && deviceZone.length <= 64 && safeId(temporaryId) && safeId(locationId));
    try { new Intl.DateTimeFormat('en', { timeZone: deviceZone }); } catch { check(false, 'invalid_time_zone'); }
    // Transport tolerance only. Both clocks are saved and no attendance judgment uses this threshold.
    const skew = Date.parse(deviceAt) - Date.parse(now);
    check(skew <= 60_000, 'device_clock_ahead');
    const delayed = Math.abs(skew) >= 60_000;
    const recorded = delayed && deviceAt < now ? deviceAt : now;
    const today = workDate(recorded);
    const start = kind === 'out' ? yield* settings.checkoutShift(subject.id, today, recorded) : yield* settings.newShift(subject.id, today, recorded);
    const starting = kind === 'in' || kind === 'additional_in';
    let segment = yield* selectTarget(subject.id, temporaryId);
    const active = yield* openFor(subject.id);
    if (starting && !segment) {
      const currentShift = active && (active.work_date === start.date ||
        (yield* settings.overnightContinues(decode(active.schedule), subject.id, today, recorded)));
      if (currentShift) segment = active;
      else {
        const previous = (yield* onDay(subject.id, start.date)).find(r => r.raw_in || r.approved);
        if (previous && kind !== 'additional_in') segment = previous;
        if (!segment) {
          const olderShift = active && active.work_date > start.date;
          if (active && !olderShift) yield* run("UPDATE dice_attendance.attendance_segments SET state='missing_out',revision=revision+1 WHERE id=?", active.id);
          const place = yield* settings.employeePlace(subject.id, locationId, start.date);
          check(place, 'invalid_location');
          const historical = today < workDate(now) &&
            !(yield* settings.overnightContinues(start.schedule, subject.id, workDate(now), now));
          segment = yield* create(subject, start.date, start.schedule, olderShift || historical ? 'missing_out' : 'open', place);
        }
      }
    }
    if (!starting && !segment) {
      const prior = active?.work_date <= today ? active : null;
      const open = prior && (prior.work_date === today ||
        (yield* settings.overnightContinues(decode(prior.schedule), subject.id, today, recorded)) || !delayed);
      const candidates = yield* onDay(subject.id, start.date);
      segment = open ? prior : candidates.find(r => r.raw_in || r.approved || r.raw_out);
      if (!segment && kind === 'out') segment = yield* create(subject, start.date, start.schedule, 'missing_in', null);
    }
    check(segment && (kind !== 'move' || segment.state === 'open'), 'no_open_segment', 409);
    const snapshotPlace = [decode(segment.start_location), decode(segment.end_location),
      ...(decode(segment.schedule)?.locations ?? [])].find(place => place?.id === locationId);
    const place = snapshotPlace ?? (yield* settings.employeePlace(subject.id, locationId, segment.work_date));
    check(place, 'invalid_location');
    yield* run('INSERT INTO dice_attendance.attendance_correlations VALUES(?,?,?) ON CONFLICT(employee,correlation) DO NOTHING', subject.id, temporaryId, segment.id);

    let duplicate = starting ? yield* eventById(segment.raw_in) : kind === 'out' ? yield* eventById(segment.raw_out) : null;
    if (kind === 'move') {
      const last = yield* get('SELECT * FROM dice_attendance.attendance_punches WHERE segment=? ORDER BY rowid DESC LIMIT 1', segment.id);
      if (decode(last?.location)?.id === place.id) duplicate = last;
    }
    if (duplicate) return receipt(duplicate, true);
    const id = randomUUID();
    yield* run(`INSERT INTO dice_attendance.attendance_punches(id,segment,kind,device_at,device_zone,server_at,recorded_at,delayed,location)
      VALUES(?,?,?,?,?,?,?,?,?)`,
      id, segment.id, kind, deviceAt, deviceZone, now, recorded, Number(delayed), JSON.stringify(place));
    if (starting) {
      yield* run('UPDATE dice_attendance.attendance_segments SET raw_in=?,revision=revision+1 WHERE id=?', id, segment.id);
    } else if (kind === 'out') {
      const next = segment.raw_in || segment.approved ? 'closed' : 'missing_in';
      yield* run('UPDATE dice_attendance.attendance_segments SET raw_out=?,end_location=?,state=?,revision=revision+1 WHERE id=?',
        id, JSON.stringify(place), next, segment.id);
    } else {
      yield* run('UPDATE dice_attendance.attendance_segments SET revision=revision+1 WHERE id=?', segment.id);
    }
    if (kind !== 'move') yield* saveSlices(segment.id);
    return receipt(yield* eventById(id), false);
  }

  function receipt(event, duplicate) {
    return { receiptId: event.id, segmentId: event.segment, serverAt: event.server_at,
      deviceAt: event.device_at, recordedAt: event.recorded_at, delayed: !!event.delayed, duplicate };
  }

  function* requestCorrection(subject, input, now) {
    const { segmentId, date, baseRevision, reason, proposedIn, proposedOut } = input;
    check(ownReason(reason) && validInstant(proposedIn) && validInstant(proposedOut) &&
      proposedIn <= proposedOut && proposedOut <= now && Number.isInteger(baseRevision) && baseRevision >= 0);
    let row;
    if (segmentId) {
      check(safeId(segmentId));
      row = yield* byId(segmentId);
      check(row?.employee === subject.id, 'forbidden', 403);
      check(row.revision === baseRevision, 'version_conflict', 409);
    } else {
      check(validInstant(proposedIn) && date === workDate(proposedIn) && baseRevision === 0 && date <= workDate(now));
      const existing = yield* onDay(subject.id, date);
      if (existing.length) {
        check(existing.length === 1 && existing[0].state === 'missing_both' &&
          !existing[0].raw_in && !existing[0].raw_out && !existing[0].approved, 'version_conflict', 409);
        row = existing[0];
      } else {
        const schedule = yield* settings.schedule(subject.id, date);
        row = yield* create(subject, date, schedule, 'missing_both', schedule?.locations.length === 1 ? schedule.locations[0] : null);
      }
    }
    const proposedDate = workDate(proposedIn);
    const overnight = row.state === 'missing_in' && row.raw_out && proposedDate === addDays(row.work_date, -1) &&
      (yield* settings.checkoutShift(subject.id, row.work_date, (yield* eventById(row.raw_out)).recorded_at));
    const overnightSchedule = overnight?.date === proposedDate && overnight.schedule?.end > proposedIn ?
      overnight.schedule : null;
    check(proposedDate === row.work_date || overnightSchedule);
    check(!(yield* pending(row.id)), 'pending_correction', 409);
    const id = randomUUID();
    const details = yield* project(row, now);
    const original = {
      rawIn: row.raw_in, rawOut: row.raw_out, effectiveIn: details.effectiveIn, effectiveOut: details.effectiveOut,
      approved: row.approved, revision: row.revision, ...(overnightSchedule ? { overnightSchedule } : {})
    };
    yield* run(`INSERT INTO dice_attendance.attendance_requests
      (id,segment,requester,base_revision,original,proposed_in,proposed_out,reason,submitted_at)
      VALUES(?,?,?,?,?,?,?,?,?)`, id, row.id, subject.id, row.revision, JSON.stringify(original), proposedIn, proposedOut, reason.trim(), now);
    yield* run('INSERT INTO dice_attendance.attendance_pending VALUES(?,?)', row.id, id);
    return { id, segmentId: row.id, revision: row.revision, reviewer: yield* settings.reviewerFor(subject, workDate(now)) };
  }

  function* decide(actor, id, input, now, authorize) {
    const { action, reason, baseRevision } = input;
    check(['approve', 'reject', 'withdraw', 'confirm'].includes(action) &&
      (action === 'reject' || reason !== undefined && reason !== '' ? ownReason(reason) : true) &&
      Number.isInteger(baseRevision) && baseRevision >= 1);
    const request = action === 'confirm' ? null : yield* get('SELECT * FROM dice_attendance.attendance_requests WHERE id=?', id);
    const row = yield* byId(action === 'confirm' ? id : request?.segment ?? '');
    check(row, 'forbidden', 403);
    yield* authorize(row, action);
    check(!request || (yield* pending(row.id)) === request.id, 'version_conflict', 409);
    if (action === 'approve') {
      const original = decode(request.original);
      const lateOutOnly = !original.rawOut && !!row.raw_out && original.rawIn === row.raw_in &&
        original.approved === row.approved && row.revision === request.base_revision + 1;
      check((row.revision === request.base_revision || lateOutOnly) &&
        (baseRevision === row.revision || lateOutOnly && baseRevision === request.base_revision), 'version_conflict', 409);
    } else {
      check(baseRevision === row.revision, 'version_conflict', 409);
    }
    if (action === 'confirm') {
      const view = yield* project(row, now);
      check(!view.pending && view.reasons.some(reason => ['delayed', 'clock_conflict', 'location_exception'].includes(reason)),
        'version_conflict', 409);
    }
    const decision = randomUUID();
    yield* run('INSERT INTO dice_attendance.attendance_decisions(id,segment,request,actor,action,reason,decided_at,base_revision) VALUES(?,?,?,?,?,?,?,?)',
      decision, row.id, request?.id ?? null, actor, action, reason?.trim() || null, now, row.revision);
    if (request) yield* run('DELETE FROM dice_attendance.attendance_pending WHERE segment=?', row.id);
    if (action === 'approve') {
      yield* run("UPDATE dice_attendance.attendance_segments SET approved=?,state='closed',revision=revision+1 WHERE id=?", decision, row.id);
      const overnight = decode(request.original).overnightSchedule;
      if (overnight) yield* run('UPDATE dice_attendance.attendance_segments SET work_date=?,schedule=? WHERE id=?',
        overnight.date, JSON.stringify(overnight), row.id);
      yield* saveSlices(row.id);
    } else if (action === 'confirm') {
      yield* run('UPDATE dice_attendance.attendance_segments SET revision=revision+1,reviewed_revision=revision+1 WHERE id=?', row.id);
      yield* saveSlices(row.id);
    }
    return { id: decision, segmentId: row.id, action };
  }

  return { byId, openFor, onDay, pending, project, punch, requestCorrection, decide };
}
