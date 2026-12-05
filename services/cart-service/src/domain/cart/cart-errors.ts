import type { ErrorCode } from '../../shared/errors/app-error.js';
import { DomainError } from '../shared/domain-error.js';
import type { CartId, ProductId } from './identifiers.js';

export class CartNotActiveError extends DomainError {
  public override readonly code: ErrorCode = 'CONFLICT';

  constructor(cartId: CartId) {
    super(`Cart ${cartId.value} is already checked out and cannot be modified.`);
  }
}

export class EmptyCartCheckoutError extends DomainError {
  constructor() {
    super('An empty cart cannot be checked out.');
  }
}

export class CartProductLimitError extends DomainError {
  constructor(limit: number) {
    super(`A cart cannot contain more than ${String(limit)} different products.`);
  }
}

export class ItemNotInCartError extends DomainError {
  public override readonly code: ErrorCode = 'NOT_FOUND';

  constructor(productId: ProductId) {
    super(`Product ${productId.value} is not in the cart.`);
  }
}
