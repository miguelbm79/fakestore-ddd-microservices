export type ErrorCode = 'NOT_FOUND' | 'VALIDATION_ERROR';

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
