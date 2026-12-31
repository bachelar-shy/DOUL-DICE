// The same Attendance workflow runs synchronously in the SQLite fixture and
// asynchronously in a PostgreSQL transaction. Each yielded query is internal SQL.
export function* get(sql, ...values) { return yield { mode: 'get', sql, values }; }
export function* all(sql, ...values) { return yield { mode: 'all', sql, values }; }
export function* run(sql, ...values) { return yield { mode: 'run', sql, values }; }

export function sqliteQueries(db, workflow) {
  let next = workflow.next();
  while (!next.done) {
    const { mode, sql, values } = next.value;
    next = workflow.next(db.prepare(sql.replaceAll('public.', '').replaceAll('dice_attendance.', ''))[mode](...values));
  }
  return next.value;
}

export async function postgresQueries(client, workflow) {
  let next = workflow.next();
  while (!next.done) {
    const { mode, sql, values } = next.value;
    let parameter = 0;
    const result = await client.query(sql.replaceAll('?', () => '$' + ++parameter), values);
    const rows = result.rows.map(row => {
      if (Object.hasOwn(row, 'rowid')) delete row.rowid;
      return row;
    });
    next = workflow.next(mode === 'get' ? rows[0] : mode === 'all' ? rows : undefined);
  }
  return next.value;
}
