import { AppError } from '@fakestore/service-kit/errors';

/** Raised when a business rule or an invariant of the domain model is violated. */
export class DomainError extends AppError {
  public readonly code = 'DOMAIN_RULE_VIOLATION';
}
