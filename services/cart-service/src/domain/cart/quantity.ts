import { DomainError } from '../shared/domain-error.js';

/** Business rule: a customer can buy at most 10 units of the same product per order. */
export const MAX_UNITS_PER_PRODUCT = 10;

export class InvalidQuantityError extends DomainError {
  constructor(received: number) {
    super(
      `Quantity must be a whole number between 1 and ${MAX_UNITS_PER_PRODUCT}, received ${String(received)}.`,
    );
  }
}

/** Value object: how many units of a product are in the cart. */
export class Quantity {
  private constructor(public readonly value: number) {}

  public static create(value: number): Quantity {
    if (!Number.isSafeInteger(value) || value < 1 || value > MAX_UNITS_PER_PRODUCT) {
      throw new InvalidQuantityError(value);
    }
    return new Quantity(value);
  }

  public add(other: Quantity): Quantity {
    return Quantity.create(this.value + other.value);
  }

  public equals(other: Quantity): boolean {
    return this.value === other.value;
  }
}
