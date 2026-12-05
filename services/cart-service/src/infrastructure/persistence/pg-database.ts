import pg from 'pg';

import type { Database, Queryable, QueryResult, Row } from './database.js';

export interface PgDatabaseOptions {
  readonly connectionString: string;
  readonly maxConnections: number;
}

async function runQuery<T extends Row>(
  client: pg.Pool | pg.PoolClient,
  sql: string,
  params: readonly unknown[],
): Promise<QueryResult<T>> {
  const result = await client.query<T>(sql, [...params]);
  return { rows: result.rows, rowCount: result.rowCount ?? 0 };
}

/** Database adapter backed by a node-postgres connection pool. */
export class PgDatabase implements Database {
  private readonly pool: pg.Pool;

  constructor({ connectionString, maxConnections }: PgDatabaseOptions) {
    this.pool = new pg.Pool({ connectionString, max: maxConnections });
  }

  public query<T extends Row = Row>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<QueryResult<T>> {
    return runQuery<T>(this.pool, sql, params);
  }

  public async transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work({
        query: <R extends Row = Row>(sql: string, params: readonly unknown[] = []) =>
          runQuery<R>(client, sql, params),
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  public close(): Promise<void> {
    return this.pool.end();
  }
}
