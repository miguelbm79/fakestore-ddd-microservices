import { AppError, type ErrorCode } from '../../shared/errors/app-error.js';

/**
 * Raised when a business rule or an invariant of the domain model is violated.
 * Subclasses may use a more specific code (for example CONFLICT or NOT_FOUND).
 */
export class DomainError extends AppError {
  public readonly code: ErrorCode = 'DOMAIN_RULE_VIOLATION';
}
