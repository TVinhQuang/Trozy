import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

// Exercise the same SQL as D1, with an isolated database for each test.
export function openTestD1() {
  const sql = new DatabaseSync(':memory:');
  for (const file of ['0001_trozy', '0002_scheduled_work', '0003_landlord_signups', '0004_tenant_link_requests', '0005_tenant_history', '0006_recovery_invoices', '0007_tenant_stays']) {
    sql.exec(readFileSync(new URL('../../cloudflare/migrations/' + file + '.sql', import.meta.url), 'utf8'));
  }
  function result(query, args) {
    const results = sql.prepare(query).all(...args);
    return { results, meta: { changes: sql.prepare('SELECT changes() AS n').get().n } };
  }
  const db = {
    prepare(query) {
      function statement(args) {
        return { query, args, bind: (...params) => statement(params),
          first: async () => sql.prepare(query).get(...args) ?? null,
          all: async () => result(query, args),
          run: async () => ({ meta: sql.prepare(query).run(...args) }) };
      }
      return statement([]);
    },
    async batch(statements) {
      sql.exec('BEGIN');
      try {
        const results = statements.map(s => result(s.query, s.args));
        sql.exec('COMMIT');
        return results;
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { sql, db };
}
