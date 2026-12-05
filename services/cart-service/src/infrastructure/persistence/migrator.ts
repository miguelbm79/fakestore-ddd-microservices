import type { Logger } from 'pino';

import type { Database } from './database.js';
import { MIGRATIONS, type Migration } from './migrations.js';

/** Arbitrary constant shared by every instance of this service. */
const MIGRATION_LOCK_KEY = 7_241_001;

/**
 * Applies pending migrations in a single transaction.
 * The advisory lock makes concurrent starts safe: if three instances boot at once,
 * the second and third wait, then find nothing left to apply.
 */
export async function runMigrations(
  database: Database,
  logger: Logger,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<string[]> {
  return database.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_KEY]);
    await tx.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);

    const { rows } = await tx.query<{ id: string }>('SELECT id FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.id));
    const pending = migrations.filter((migration) => !applied.has(migration.id));

    for (const migration of pending) {
      for (const statement of migration.statements) {
        await tx.query(statement);
      }
      await tx.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
      logger.info({ migration: migration.id }, 'Applied database migration');
    }
    return pending.map((migration) => migration.id);
  });
}
