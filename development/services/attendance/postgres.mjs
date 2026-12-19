import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { attendancePrefix, attendanceWorkflow, attendanceWrite } from './service.mjs';
import { postgresQueries } from './query.mjs';
import { check, fail } from './settings.mjs';

const diceAccount = id => typeof id === 'string' && /^[a-z][a-z0-9_-]{2,39}$/.test(id);
const schemaName = 'dice_attendance';
const scope = 'SET LOCAL search_path = pg_catalog, pg_temp';
const attendanceLockNamespace = 0x44494341;
const configurationLock = 0;
// Zero is reserved for configuration. An employee-key collision only serializes those employees.
const employeeLock = id => createHash('sha256').update(id).digest().readInt32BE() || -2147483648;
const attendanceLockOwner = {
  corrections: 'SELECT s.employee FROM dice_attendance.attendance_requests r' +
    ' JOIN dice_attendance.attendance_segments s ON s.id=r.segment WHERE r.id=$1',
  segments: 'SELECT employee FROM dice_attendance.attendance_segments WHERE id=$1'
};
const retryableConstraints = new Set([
  'attendance_one_open', 'attendance_receipts_pkey', 'attendance_pending_pkey',
  'attendance_pending_request_key', 'attendance_decisions_request_key',
  'attendance_declared_locations_employee_name_key'
]);

const readiness = `
  SELECT s.version = 1
    AND has_schema_privilege('dice_attendance', 'USAGE')
    AND NOT has_schema_privilege('dice_attendance', 'CREATE')
    AND NOT (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls)
    AND has_column_privilege('public.users', 'id', 'SELECT')
    AND has_column_privilege('public.users', 'name', 'SELECT')
    AND has_column_privilege('public.departments', 'id', 'SELECT')
    AND has_column_privilege('public.departments', 'name', 'SELECT')
    AND has_column_privilege('public.employee_profiles', 'user_id', 'SELECT')
    AND has_column_privilege('public.employee_profiles', 'department_id', 'SELECT')
    AND has_column_privilege('public.employee_profiles', 'enabled', 'SELECT')
    AND has_column_privilege('dice_attendance.attendance_segments', 'revision', 'UPDATE')
    AND has_table_privilege('dice_attendance.attendance_pending', 'DELETE')
    AND has_function_privilege('pg_catalog.pg_advisory_lock(integer,integer)', 'EXECUTE')
    AND has_function_privilege('pg_catalog.pg_advisory_lock_shared(integer,integer)', 'EXECUTE')
    AND has_function_privilege('pg_catalog.pg_advisory_unlock(integer,integer)', 'EXECUTE')
    AND has_function_privilege('pg_catalog.pg_advisory_unlock_shared(integer,integer)', 'EXECUTE')
    AND to_regclass('dice_attendance.attendance_one_open') IS NOT NULL
    AND (
      SELECT count(*) = 7 FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'dice_attendance' AND t.tgname = 'attendance_append_only' AND t.tgenabled = 'O'
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'dice_attendance' AND (
        c.relkind = 'r' AND (NOT has_table_privilege(c.oid, 'SELECT')
          OR (c.relname <> 'attendance_schema' AND NOT has_table_privilege(c.oid, 'INSERT'))
          OR (c.relname <> 'attendance_pending' AND has_table_privilege(c.oid, 'DELETE'))
          OR (c.relname <> 'attendance_segments' AND has_any_column_privilege(c.oid, 'UPDATE'))
          OR has_table_privilege(c.oid, 'TRUNCATE'))
        OR c.relkind = 'S' AND NOT has_sequence_privilege(c.oid, 'USAGE')
      )
    ) AS ready
  FROM dice_attendance.attendance_schema s
  JOIN pg_roles r ON r.rolname = current_user
`;

function retryable(error) {
  return error.code === '40001' || error.code === '40P01' ||
    (error.code === '23505' && error.schema === schemaName && retryableConstraints.has(error.constraint));
}

async function lockWriteScope(client, actor, path, acquire) {
  const configuring = path === attendancePrefix + '/settings';
  await acquire(configurationLock, !configuring);
  if (configuring) return;

  const decision = path.slice(attendancePrefix.length).match(/^\/(?:(corrections)\/([\w-]+)\/decision|(segments)\/([\w-]+)\/confirm)$/);
  let owner = actor;
  if (decision) {
    const resource = decision[1] ?? decision[3];
    const id = decision[2] ?? decision[4];
    const { rows } = await client.query(attendanceLockOwner[resource], [id]);
    // A correction's segment and the segment's employee are immutable references.
    // The workflow rechecks existence and authorization inside the write snapshot.
    check(rows[0]?.employee, 'forbidden', 403);
    owner = rows[0].employee;
  }
  const keys = [...new Set([employeeLock(actor), employeeLock(owner)])].sort((a, b) => a - b);
  for (const key of keys) await acquire(key, false);
}

async function transaction(pool, writePath, before, work, recheck) {
  for (let attempt = 0; ; attempt++) {
    const session = await before();
    const client = await pool.connect();
    let begun = false;
    let unusable;
    const locks = [];
    try {
      check(session.expiresAt > Date.now(), 'login_required', 401);
      if (writePath) {
        // Take session locks before the write snapshot. A transaction waiting on
        // the same employee must see the preceding commit when it checks receipts.
        await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
        begun = true;
        await client.query("SET LOCAL lock_timeout = '3s'");
        await client.query("SET LOCAL statement_timeout = '5s'");
        await lockWriteScope(client, session.id, writePath, async (key, shared) => {
          const suffix = shared ? '_shared' : '';
          try {
            await client.query('SELECT pg_catalog.pg_advisory_lock' + suffix + '($1::integer,$2::integer)',
              [attendanceLockNamespace, key]);
            locks.push({ key, suffix });
          } catch (error) {
            unusable = error;
            throw error;
          }
        });
        await client.query('COMMIT');
        begun = false;
        check(session.expiresAt > Date.now(), 'login_required', 401);
      }
      await client.query(writePath ? 'BEGIN ISOLATION LEVEL REPEATABLE READ' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      begun = true;
      await client.query(scope);
      await client.query("SET LOCAL lock_timeout = '3s'");
      await client.query("SET LOCAL statement_timeout = '5s'");
      const result = await work(client);
      check(session.expiresAt > Date.now(), 'login_required', 401);
      recheck?.(session.id);
      await client.query('COMMIT');
      begun = false;
      return result;
    } catch (error) {
      if (begun) {
        try { await client.query('ROLLBACK'); } catch (rollbackError) { unusable = rollbackError; }
      }
      if (error.code === '55P03' || error.code === '57014') throw fail(503, 'attendance_busy');
      if (!writePath || !retryable(error)) throw error;
      if (attempt >= 5) throw fail(503, 'attendance_busy');
    } finally {
      if (!unusable) {
        try {
          for (const { key, suffix } of locks.reverse()) {
            const { rows } = await client.query('SELECT pg_catalog.pg_advisory_unlock' + suffix + '($1::integer,$2::integer) AS released',
              [attendanceLockNamespace, key]);
            if (rows[0]?.released !== true) throw Error('Attendance advisory lock was not released');
          }
        } catch (error) { unusable = error; }
      }
      client.release(unusable);
    }
    // The next attempt reads current role and employee state in a fresh transaction.
    await pause(4 * 2 ** attempt);
  }
}

function enrollment(pilot) {
  if (pilot == null || pilot.enabled === false) return null;
  const accounts = pilot?.accounts;
  const configurators = pilot?.configurators ?? [];
  if (pilot?.enabled !== true || !Array.isArray(accounts) || !accounts.length ||
      !accounts.every(diceAccount) || new Set(accounts).size !== accounts.length ||
      !Array.isArray(configurators) || !configurators.every(id => accounts.includes(id))) {
    throw Error('Explicit Attendance pilot enrollment is required');
  }
  return { accounts: new Set(accounts), configurators: new Set(configurators) };
}

// authenticate must use the existing pilot bearer and organization session policy.
// It runs outside a checked-out client so it can safely use the same host pool.
export function createPostgresAttendance({ pool, pilot, authenticate, recheck, clock = Date.now } = {}) {
  const allowed = enrollment(pilot);
  if (!allowed) return Object.freeze({
    enabled: false,
    async ready() { return false; },
    async admitted() { return false; },
    async handle() { throw fail(404, 'not_found'); }
  });
  if (typeof pool?.connect !== 'function' || typeof pool?.query !== 'function' ||
      typeof authenticate !== 'function' || typeof clock !== 'function' ||
      (recheck !== undefined && typeof recheck !== 'function')) throw Error('Authenticated PostgreSQL pilot host required');

  const workflow = attendanceWorkflow({ ...allowed, clock });
  let schemaReady = false;

  async function verified(req, expectedId) {
    const session = await authenticate(req);
    check(diceAccount(session?.id) && Number.isFinite(session.expiresAt) && session.expiresAt > Date.now() &&
      (expectedId === undefined || expectedId === session.id), 'login_required', 401);
    check(allowed.accounts.has(session.id), 'forbidden', 403);
    return { id: session.id, expiresAt: session.expiresAt };
  }

  async function ready() {
    schemaReady = false;
    try {
      const result = await pool.query(readiness);
      schemaReady = result.rows.length === 1 && result.rows[0].ready === true;
      return schemaReady;
    } catch (error) {
      if (['3F000', '42P01', '42501'].includes(error.code)) return false;
      throw error;
    }
  }

  async function admitted(req) {
    if (!schemaReady) return false;
    try {
      const auth = await verified(req);
      const enabled = await transaction(pool, null, () => Promise.resolve(auth), client =>
        postgresQueries(client, workflow.admitted(auth.id)));
      if (enabled) await verified(req, auth.id);
      return enabled;
    } catch (error) {
      if ([401, 403].includes(error.status)) return false;
      throw error;
    }
  }

  async function handle(req, { method, url, body }) {
    const path = url.pathname;
    check(path === attendancePrefix || path.startsWith(attendancePrefix + '/'), 'not_found', 404);
    const auth = await verified(req);
    check(schemaReady, 'attendance_unavailable', 503);
    if (method === 'POST' && path === attendancePrefix + '/punch') {
      check(req.headers['x-attendance-account'] === auth.id, 'forbidden', 403);
    }
    const input = method === 'POST' ? await body() : null;
    const result = await transaction(pool, attendanceWrite(method, url) ? path : null, () => verified(req, auth.id),
      client => postgresQueries(client, workflow.dispatch(auth.id, method, url, input)),
      recheck && (id => recheck(req, id)));
    const current = await verified(req, auth.id);
    return method === 'GET' && (path === attendancePrefix || path === attendancePrefix + '/today') ?
      { ...result, expiresAt: current.expiresAt } : result;
  }

  return Object.freeze({ enabled: true, ready, admitted, handle });
}
