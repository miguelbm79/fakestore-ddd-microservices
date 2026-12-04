import { DomainError } from '../shared/domain-error.js';

const MIN_RATE = 0;
const MAX_RATE = 5;

/** Value object: average customer rating (0 to 5) and how many ratings produced it. */
export class Rating {
  private constructor(
    public readonly rate: number,
    public readonly count: number,
  ) {}

  public static create(rate: number, count: number): Rating {
    if (!Number.isFinite(rate) || rate < MIN_RATE || rate > MAX_RATE) {
      throw new DomainError(
        `Rating must be between ${MIN_RATE} and ${MAX_RATE}, received ${String(rate)}.`,
      );
    }
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new DomainError(
        `Rating count must be a non-negative integer, received ${String(count)}.`,
      );
    }
    return new Rating(rate, count);
  }

  public static none(): Rating {
    return new Rating(MIN_RATE, 0);
  }

  public equals(other: Rating): boolean {
    return this.rate === other.rate && this.count === other.count;
  }
}
