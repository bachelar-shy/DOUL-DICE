import { LeaveError } from './domain.mjs';

export function memoryStore(initial) {
  const states = new Map(Object.entries(structuredClone(initial)));
  const queues = new Map();
  const missing = () => { throw new LeaveError('tenant_unregistered', 404); };
  return {
    async read(tenant, operation) {
      const state = states.get(tenant);
      return state ? operation(structuredClone(state)) : missing();
    },
    async write(tenant, operation) {
      const previous = queues.get(tenant) ?? Promise.resolve();
      const current = previous.then(async () => {
        const state = states.get(tenant);
        if (!state) missing();
        const next = structuredClone(state);
        const value = await operation(next);
        states.set(tenant, next);
        return value;
      });
      const tail = current.catch(() => {});
      queues.set(tenant, tail);
      try { return await current; }
      finally { if (queues.get(tenant) === tail) queues.delete(tenant); }
    },
  };
}

export function postgresStore(pool) {
  function checked(rows) {
    if (rows.length !== 1) throw new LeaveError('tenant_unregistered', 404);
    if (rows[0].state?.schemaVersion !== 1) throw new LeaveError('schema_unavailable', 503);
    return rows[0].state;
  }
  return {
    async read(tenant, operation) {
      const result = await pool.query('SELECT state FROM dice_leave.tenant_state WHERE tenant_id = $1',[tenant]);
      return operation(checked(result.rows));
    },
    async write(tenant, operation) {
      const client = await pool.connect();
      let damaged;
      try {
        await client.query('BEGIN');
        await client.query("SET LOCAL lock_timeout = '3s'");
        const result = await client.query(
          'SELECT state FROM dice_leave.tenant_state WHERE tenant_id = $1 FOR UPDATE',[tenant]);
        const state = checked(result.rows);
        const response = await operation(state);
        if (response?.replayed !== true) {
          const saved = await client.query(
            'UPDATE dice_leave.tenant_state SET state = $2::jsonb, revision = revision + 1, updated_at = clock_timestamp() WHERE tenant_id = $1',
            [tenant,JSON.stringify(state)]);
          if (saved.rowCount !== 1) throw new LeaveError('schema_unavailable',503);
        }
        await client.query('COMMIT');
        return response;
      } catch (error) {
        try { await client.query('ROLLBACK'); }
        catch (rollback) { damaged = rollback; }
        if (['55P03','40001','40P01'].includes(error.code)) throw new LeaveError('retry_same_key',503);
        throw error;
      } finally {
        client.release(damaged);
      }
    },
  };
}
