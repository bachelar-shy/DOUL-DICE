import { readFileSync } from 'node:fs';

const schema = new URL('../../infra/sqlite/attendance-v1.sql', import.meta.url);
const journal = ['settings', 'declared_locations', 'punches', 'day_slices', 'requests', 'decisions', 'receipts'];

export function attendanceTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function migrateAttendance(db) {
  db.exec('PRAGMA busy_timeout=5000');
  attendanceTransaction(db, () => {
    const present = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='attendance_schema' AND type='table'").get();
    if (present) {
      if (db.prepare('SELECT version FROM attendance_schema').get()?.version !== 1) {
        throw Error('Unsupported Attendance schema');
      }
      return;
    }
    db.exec(readFileSync(schema, 'utf8'));
    for (const table of journal) {
      for (const action of ['UPDATE', 'DELETE']) {
        db.exec(`CREATE TRIGGER attendance_${table}_no_${action.toLowerCase()}
          BEFORE ${action} ON attendance_${table}
          BEGIN SELECT RAISE(ABORT, 'Attendance journal is immutable'); END;`);
      }
    }
  });
}
