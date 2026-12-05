export type Row = Record<string, unknown>;

export interface QueryResult<T extends Row> {
  readonly rows: T[];
  /** Rows affected by INSERT/UPDATE/DELETE. */
  readonly rowCount: number;
}

export interface Queryable {
  query<T extends Row = Row>(sql: string, params?: readonly unknown[]): Promise<QueryResult<T>>;
}

/**
 * Minimal database port used by the repository and the migrator.
 * Production uses node-postgres (pg); tests use PGlite, a real PostgreSQL engine compiled
 * to WebAssembly that runs in-process without Docker.
 */
export interface Database extends Queryable {
  /** Runs `work` in a transaction: COMMIT if it resolves, ROLLBACK if it throws. */
  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const UNIQUE_VIOLATION = '23505';

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === UNIQUE_VIOLATION
  );
}
