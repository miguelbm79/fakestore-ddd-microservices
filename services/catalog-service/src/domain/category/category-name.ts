import { DomainError } from '../shared/domain-error.js';

const MAX_LENGTH = 50;

/**
 * Value object: a category is identified by its name, normalized to lower case
 * so "Electronics" and "electronics " are the same category.
 */
export class CategoryName {
  private constructor(public readonly value: string) {}

  public static create(raw: string): CategoryName {
    const normalized = raw.trim().toLowerCase();
    if (normalized.length === 0 || normalized.length > MAX_LENGTH) {
      throw new DomainError(`Category name must have between 1 and ${MAX_LENGTH} characters.`);
    }
    return new CategoryName(normalized);
  }

  public equals(other: CategoryName): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return this.value;
  }
}
