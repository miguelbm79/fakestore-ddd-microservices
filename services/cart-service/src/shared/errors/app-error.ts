export type ErrorCode =
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'CONFLICT'
  | 'DOMAIN_RULE_VIOLATION'
  | 'UPSTREAM_ERROR'
  | 'UPSTREAM_UNAVAILABLE';

export interface ValidationIssue {
  readonly field: string;
  readonly message: string;
}

/**
 * Base class for expected (operational) errors.
 * Each subclass carries a stable `code` that the HTTP layer maps to a status code,
 * so the domain and application layers never need to know about HTTP.
 */
export abstract class AppError extends Error {
  public abstract readonly code: ErrorCode;

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class NotFoundError extends AppError {
  public readonly code = 'NOT_FOUND';
}

export class ValidationError extends AppError {
  public readonly code = 'VALIDATION_ERROR';

  constructor(
    message: string,
    public readonly issues: readonly ValidationIssue[] = [],
  ) {
    super(message);
  }
}

/** The caller did not prove who they are. */
export class UnauthorizedError extends AppError {
  public readonly code = 'UNAUTHORIZED';
}

/** Two requests changed the same data at the same time (optimistic locking). */
export class ConcurrentModificationError extends AppError {
  public readonly code = 'CONFLICT';
}

/** An external system answered with an error or with data we cannot understand. */
export class UpstreamServiceError extends AppError {
  public readonly code = 'UPSTREAM_ERROR';
}

/** An external system is considered down (for example, its circuit breaker is open). */
export class UpstreamUnavailableError extends AppError {
  public readonly code = 'UPSTREAM_UNAVAILABLE';

  constructor(
    message: string,
    public readonly retryAfterSeconds: number,
  ) {
    super(message);
  }
}
