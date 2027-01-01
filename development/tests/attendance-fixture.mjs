import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createDice } from '../services/server.mjs';
import { workDate } from '../services/attendance/time.mjs';

export const prefix = '/api/workplace/attendance';
export const testPassword = 'AttendanceFixture-42!';
export const fixtureTransportCancellationCode = 'ERR_DICE_FIXTURE_TRANSPORT_CANCELLED';
const defaultClock = '2026-12-18T00:50:00.000Z';
const ids = ['office', 'field', 'night', 'lead', 'alternate', 'outside', 'unassigned'];

export function requestTransport() {
  const origin = 'http://127.0.0.1:19973';
  let handler, closed = false;
  const cancelled = () => Object.assign(Error('Synthetic transport request cancelled'), { code: fixtureTransportCancellationCode });
  const pending = new Set();
  const original = http.createServer;
  http.createServer = callback => {
    handler = callback;
    const server = new EventEmitter();
    server.address = () => ({ port: 19973 });
    server.listen = (_port, host, ready) => { assert.equal(host, '127.0.0.1'); ready(); };
    server.close = callback => callback();
    return server;
  };
  return {
    origin,
    restore: () => { http.createServer = original; },
    pendingCount: () => pending.size,
    cancelPending() {
      closed = true;
      const active = [...pending];
      for (const cancel of active) cancel();
      return active.length;
    },
    request(path, { method = 'GET', headers = {}, body } = {}) {
      return new Promise((done, reject) => {
        if (closed) { reject(cancelled()); return; }
        let settled = false, cancel;
        const finish = (error, value) => {
          if (settled) return;
          settled = true;
          pending.delete(cancel);
          if (error) reject(error); else done(value);
        };
        const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
        const url = new URL(path, origin);
        req.url = url.pathname + url.search;
        req.method = method;
        req.socket = { remoteAddress: '127.0.0.1' };
        req.headers = { host: '127.0.0.1:19973', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers };
        const res = Object.assign(new EventEmitter(), {
          destroyed: false,
          writeHead(status, outgoing) { this.status = status; this.headers = outgoing; this.headersSent = true; },
          end(content) {
            const text = content?.toString() ?? '';
            finish(null, { status: this.status, headers: this.headers, text,
              data: this.headers['Content-Type'].startsWith('application/json') ? JSON.parse(text) : null });
          },
          destroy(error) {
            if (settled) return;
            this.destroyed = true;
            this.emit('close');
            finish(error ?? cancelled());
          }
        });
        cancel = () => {
          if (settled) return;
          req.destroy();
          res.destroy(cancelled());
        };
        pending.add(cancel);
        try { Promise.resolve(handler(req, res)).catch(error => finish(error)); }
        catch (error) { finish(error); }
      });
    }
  };
}
export async function attendanceFixture({ transport, start = defaultClock, provision = false } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'dice-attendance-'));
  const database = join(directory, 'fixture.sqlite');
  let clock = Date.parse(start);
  const server = createDice({ database, attendanceFixture: { configurators: ['minh'], clock: () => clock } });
  const origin = await server.start();
  const db = new DatabaseSync(database);
  db.exec("PRAGMA foreign_keys=ON; INSERT INTO departments(id,name) VALUES('crew','Fixture Crew'),('other','Fixture Other')");
  if (provision) {
    await server.provisionBatch(ids.map(id => ({ id, name: 'Fixture ' + id, password: testPassword })));
  }
  const tokens = new Map();
  const assign = (id, department) => {
    db.prepare('INSERT OR IGNORE INTO users(id,name) VALUES(?,?)').run(id, 'Fixture ' + id);
    db.prepare(`INSERT INTO employee_profiles(user_id,department_id) VALUES(?,?)
      ON CONFLICT(user_id) DO UPDATE SET department_id=excluded.department_id`).run(id, department);
    const token = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');
    db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),
      id, Date.now() + 3600000, 'fixture');
    tokens.set(id, token);
    return token;
  };
  for (const id of [...ids, 'minh']) assign(id, id === 'outside' ? 'other' : 'crew');
  async function request(path, options) {
    if (transport) return transport.request(path, options);
    const response = await fetch(origin + path, {
      method: options?.method ?? 'GET', headers: { ...options?.headers,
        ...(options?.body ? { 'content-type': 'application/json' } : {}) },
      ...(options?.body ? { body: JSON.stringify(options.body) } : {})
    });
    const text = await response.text();
    return { status: response.status, headers: Object.fromEntries(response.headers), text,
      data: response.headers.get('content-type')?.startsWith('application/json') ? JSON.parse(text) : null };
  }
  const call = (actor, path, body, token = tokens.get(actor)) => request(prefix + path, {
    method: body ? 'POST' : 'GET', body,
    headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body && path === '/punch' ? { 'x-attendance-account': actor } : {}) }
  });
  async function expect(actor, path, body, status = 200) {
    const response = await call(actor, path, body);
    assert.equal(response.status, status, JSON.stringify(response.data));
    return response.data;
  }
  const set = (kind, target, value, effectiveFrom = workDate(clock), baseRevision = 0) =>
    expect('minh', '/settings', { kind, target, value, effectiveFrom, baseRevision, requestId: randomUUID() });
  const plan = (locations, start = 480, end = 1020, breaks = [[720, 780]]) => ({
    weekdays: [0, 1, 2, 3, 4, 5, 6], start, end, breaks, locations
  });
  await set('location', 'hq', { name: 'Fixture office', active: true });
  await set('location', 'site-a', { name: 'Fixture site A', active: true });
  await set('location', 'site-b', { name: 'Fixture site B', active: true });
  await set('reviewers', 'crew', { primary: 'lead', alternate: 'alternate', operators: ['minh'], exporters: ['lead'] });
  const schedules = {
    office: await set('schedule', 'office', plan(['hq'])),
    field: await set('schedule', 'field', plan(['site-a'])),
    night: await set('schedule', 'night', plan(['site-a'], 1320, 1800, []))
  };
  return {
    origin, directory, database, server, db, request, call, expect, assign, plan, set, schedules,
    advance: value => { clock = Date.parse(value); },
    punch(kind, locationId, temporaryId = randomUUID(), deviceAt = new Date(clock).toISOString(), requestId = randomUUID()) {
      return { requestId, kind, temporaryId, deviceAt, deviceZone: 'Asia/Ho_Chi_Minh', locationId };
    },
    async close() {
      db.close();
      await server.close();
      await rm(directory, { recursive: true, force: true });
    }
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fixture = await attendanceFixture({ start: new Date().toISOString(), provision: true });
  console.log('Attendance fixture:', fixture.origin + '/workplace');
  console.log('Synthetic accounts:', ids.join(', '), '· password:', testPassword);
  console.log('For configuration, enter through DICE as the Minh test account.');
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void fixture.close());
}
