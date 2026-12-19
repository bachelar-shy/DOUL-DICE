import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createAttendance, attendancePrefix } from '../services/attendance/service.mjs';

const date = '2026-12-18';
const future = '2026-12-19';
const instant = Date.parse('2026-12-18T00:50:00.000Z');

function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE departments(id TEXT PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE employee_profiles(user_id TEXT PRIMARY KEY,department_id TEXT,enabled INTEGER NOT NULL DEFAULT 1);
    INSERT INTO departments VALUES('crew','Crew'),('other','Other');
  `);
  const profiles = [
    ['minh','crew'], ['employee-a','crew'], ['employee-future','crew'],
    ['lead','crew'], ['alternate','crew'], ['other-employee','other']
  ];
  for (const [id, department] of profiles) {
    db.prepare('INSERT INTO users VALUES(?,?)').run(id, id);
    db.prepare('INSERT INTO employee_profiles(user_id,department_id,enabled) VALUES(?,?,1)')
      .run(id, department);
  }
  const app = createAttendance(db, { configurators: ['minh'], clock: () => instant });
  const get = (actor, queryDate) => app.handle(actor, 'GET', new URL(attendancePrefix + '/settings?date=' + queryDate, 'http://fixture.test'), null);
  const set = (kind, target, effectiveFrom, value, baseRevision = 0) => app.handle('minh', 'POST',
    new URL(attendancePrefix + '/settings', 'http://fixture.test'), {
      requestId: randomUUID(), kind, target, effectiveFrom, baseRevision, value
    });
  return { db, app, get, set };
}

test('RD05 readiness is effective-date based, uses active eligible reviewers, and remains configurator-only', t => {
  const { db, app, get, set } = setup();
  t.after(() => db.close());
  set('location', 'hq', date, { name: 'HQ', active: true });
  set('reviewers', 'crew', date, { primary: 'lead', alternate: 'alternate' });
  const plan = { weekdays: [0,1,2,3,4,5,6], start: 540, end: 1020, breaks: [[720,780]], locations: ['hq'] };
  const assigned = set('schedule', 'employee-a', date, plan);
  set('schedule', 'employee-future', future, plan);

  const preview = app.handle('minh', 'POST', new URL(attendancePrefix + '/settings/preview', 'http://fixture.test'), {
    kind: 'schedule', target: 'employee-a', effectiveFrom: date, baseRevision: assigned.revision, value: plan
  });
  assert.equal(preview.affectedCount, 1);
  assert.throws(() => set('schedule', 'employee-a', date, plan, 0), error => error.status === 409 && error.message === 'version_conflict');

  assert.deepEqual(get('minh', date).readiness, {
    date, employeesMissingSchedule: 5, departmentsMissingReviewer: 1
  });
  assert.deepEqual(get('minh', future).readiness, {
    date: future, employeesMissingSchedule: 4, departmentsMissingReviewer: 1
  });
  assert.throws(() => get('minh', '2026-02-30'), error => error.status === 400);
  assert.throws(() => get('employee-a', date), error => error.status === 403);

  db.prepare("UPDATE employee_profiles SET department_id='other' WHERE user_id IN ('lead','alternate')").run();
  assert.deepEqual(get('minh', date).readiness, {
    date, employeesMissingSchedule: 5, departmentsMissingReviewer: 2
  });
});
