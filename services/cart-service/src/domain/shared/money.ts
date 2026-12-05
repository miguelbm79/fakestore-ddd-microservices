import { DomainError } from './domain-error.js';

/** ISO 4217 currency code, e.g. "USD" or "COP". */
export type Currency = string;

const ISO_4217_CODE = /^[A-Z]{3}$/;
const CENTS_PER_UNIT = 100;

export class CurrencyMismatchError extends DomainError {
  constructor(expected: Currency, received: Currency) {
    super(`Cannot combine amounts in ${received} with amounts in ${expected}.`);
  }
}

/**
 * Value object for prices. Amounts are stored as integer cents (minor units), so adding
 * and multiplying prices is exact. Instances are immutable: operations return new Money.
 */
export class Money {
  private constructor(
    public readonly amountInCents: number,
    public readonly currency: Currency,
  ) {}

  public static fromCents(amountInCents: number, currency: Currency): Money {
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

  public static zero(currency: Currency): Money {
    return Money.fromCents(0, currency);
  }

  public add(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.fromCents(this.amountInCents + other.amountInCents, this.currency);
  }

  public multiply(factor: number): Money {
    if (!Number.isSafeInteger(factor) || factor < 0) {
      throw new DomainError(`Money can only be multiplied by a non-negative integer.`);
    }
    return Money.fromCents(this.amountInCents * factor, this.currency);
  }

  public toDecimal(): number {
    return this.amountInCents / CENTS_PER_UNIT;
  }

  public equals(other: Money): boolean {
    return this.amountInCents === other.amountInCents && this.currency === other.currency;
  }

  public assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency) {
      throw new CurrencyMismatchError(this.currency, other.currency);
    }
  }
}
