import { DomainError } from '../shared/domain-error.js';

/** Value object: the identity of a product. Always a positive integer. */
export class ProductId {
  private constructor(public readonly value: number) {}

  public static create(value: number): ProductId {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new DomainError(`Product id must be a positive integer, received ${String(value)}.`);
    }
    return new ProductId(value);
  }

  public equals(other: ProductId): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return String(this.value);
  }
}
