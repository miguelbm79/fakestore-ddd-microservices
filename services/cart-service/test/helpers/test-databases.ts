import { PGlite } from '@electric-sql/pglite';

import type {
  Database,
  Queryable,
  QueryResult,
  Row,
} from '../../src/infrastructure/persistence/database.js';
import { PgDatabase } from '../../src/infrastructure/persistence/pg-database.js';

interface PgliteQueryable {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[]; affectedRows?: number }>;
}

async function runQuery<T extends Row>(
  db: PgliteQueryable,
  sql: string,
  params: readonly unknown[],
): Promise<QueryResult<T>> {
  const result = await db.query(sql, [...params]);
  return { rows: result.rows as T[], rowCount: result.affectedRows ?? 0 };
}

/** Database adapter over PGlite: real PostgreSQL in WebAssembly, in memory, no Docker. */
export class PgliteDatabase implements Database {
  private constructor(private readonly db: PGlite) {}

  public static async create(): Promise<PgliteDatabase> {
    return new PgliteDatabase(await PGlite.create());
  }

  public query<T extends Row = Row>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<QueryResult<T>> {
    return runQuery<T>(this.db, sql, params);
  }

  public transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) =>
      work({
        query: <R extends Row = Row>(sql: string, params: readonly unknown[] = []) =>
          runQuery<R>(tx, sql, params),
      }),
    );
  }

  public close(): Promise<void> {
    return this.db.close();
  }
}

export interface TestDatabaseFactory {
  readonly name: string;
  readonly create: () => Promise<Database>;
}

/**
 * PGlite always runs. A real PostgreSQL also runs when TEST_DATABASE_URL is set
 * (for example in CI), so the same tests prove the production adapter too.
 */
export function testDatabaseFactories(): TestDatabaseFactory[] {
  const factories: TestDatabaseFactory[] = [
    { name: 'PGlite', create: () => PgliteDatabase.create() },
  ];
  const url = process.env.TEST_DATABASE_URL;
  if (url) {
    factories.push({
      name: 'PostgreSQL',
      create: () => Promise.resolve(new PgDatabase({ connectionString: url, maxConnections: 5 })),
    });
  }
  return factories;
}

/** Drops everything the service creates, so each suite starts from an empty schema. */
export async function resetSchema(database: Database): Promise<void> {
  await database.query('DROP TABLE IF EXISTS cart_items, carts, schema_migrations CASCADE');
}
