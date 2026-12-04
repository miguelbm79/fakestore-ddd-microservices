import { DomainError } from '../shared/domain-error.js';

/** ISO 4217 currency code, e.g. "USD" or "COP". */
export type Currency = string;

const ISO_4217_CODE = /^[A-Z]{3}$/;
const CENTS_PER_UNIT = 100;
/** Tolerance for binary floating point noise, e.g. 109.95 * 100 = 10994.999999999998. */
const FLOATING_POINT_TOLERANCE = 1e-6;

/**
 * Value object for prices. Amounts are stored as integer cents (minor units) to avoid
 * floating point rounding errors when adding or multiplying prices.
 */
export class Money {
  private constructor(
    public readonly amountInCents: number,
    public readonly currency: Currency,
  ) {}

  public static fromCents(amountInCents: number, currency: Currency = 'USD'): Money {
    if (!Number.isSafeInteger(amountInCents) || amountInCents < 0) {
      throw new DomainError(
        `Money amount must be a non-negative whole number of cents, received ${String(amountInCents)}.`,
      );
    }
    if (!ISO_4217_CODE.test(currency)) {
      throw new DomainError(`Currency must be an ISO 4217 code, received "${currency}".`);
    }
    return new Money(amountInCents, currency);
  }

  public static fromDecimal(amount: number, currency: Currency = 'USD'): Money {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new DomainError(
        `Money amount must be a non-negative number, received ${String(amount)}.`,
      );
    }
    const exactCents = amount * CENTS_PER_UNIT;
    const cents = Math.round(exactCents);
    if (Math.abs(exactCents - cents) > FLOATING_POINT_TOLERANCE) {
      throw new DomainError(
        `Money amount cannot have more than two decimals, received ${String(amount)}.`,
      );
    }
    return Money.fromCents(cents, currency);
  }

  public toDecimal(): number {
    return this.amountInCents / CENTS_PER_UNIT;
  }

  public equals(other: Money): boolean {
    return this.amountInCents === other.amountInCents && this.currency === other.currency;
  }
}
