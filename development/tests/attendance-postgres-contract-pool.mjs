import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrateAttendance } from '../services/attendance/schema.mjs';

// Provides query results for the host tests without a PostgreSQL socket.
// The PostgreSQL Docker suite checks actual grants, isolation and advisory locks.
export function contractPool(t, onQuery = () => {}) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE departments(id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE employee_profiles(user_id TEXT PRIMARY KEY, department_id TEXT, enabled INTEGER NOT NULL);
  `);
  migrateAttendance(db);
  const calls = [];
  let ready = true;
  let available = Promise.resolve();
  const sqliteSql = sql => sql.replaceAll(/\$\d+/g, '?').replaceAll('dice_attendance.', '').replaceAll('public.', '');
  const admin = async (sql, args = []) => db.prepare(sqliteSql(sql)).run(...args);
  const pool = {
    async query(sql) {
      assert.match(sql, /has_schema_privilege/);
      return { rows: [{ ready }] };
    },
    async connect() {
      const previous = available;
      let release;
      available = new Promise(resolve => { release = resolve; });
      await previous;
      return {
        async query(sql, args = []) {
          calls.push(sql);
          await onQuery(sql, args);
          if (sql.startsWith('SELECT pg_catalog.pg_advisory_')) return { rows: [{ released: true }] };
          if (sql.startsWith('SET LOCAL ')) return { rows: [] };
          if (sql.startsWith('BEGIN ISOLATION LEVEL')) {
            db.exec('BEGIN');
            return { rows: [] };
          }
          if (sql === 'ROLLBACK' || sql === 'COMMIT') {
            db.exec(sql);
            return { rows: [] };
          }
          const statement = db.prepare(sqliteSql(sql));
          if (/^\s*SELECT/i.test(sql) || /RETURNING/i.test(sql)) {
            const rows = statement.all(...args);
            // PostgreSQL parses JSON types on retrieval.
            for (const row of rows) for (const column of ['value', 'schedule', 'start_location', 'end_location', 'original', 'location', 'result']) {
              if (typeof row[column] === 'string') row[column] = JSON.parse(row[column]);
            }
            return { rows };
          }
          statement.run(...args);
          return { rows: [] };
        },
        release
      };
    }
  };
  return { admin, calls, pool, setReady: value => { ready = value; } };
}
