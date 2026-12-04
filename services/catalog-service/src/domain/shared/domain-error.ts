import { AppError } from '../../shared/errors/app-error.js';

/** Raised when a business rule or an invariant of the domain model is violated. */
export class DomainError extends AppError {
  public readonly code = 'DOMAIN_RULE_VIOLATION';
}
