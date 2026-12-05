import { describe, expect, it } from 'vitest';

import { CartId, CustomerId, ProductId } from '../../../src/domain/cart/identifiers.js';
import { MAX_UNITS_PER_PRODUCT, Quantity } from '../../../src/domain/cart/quantity.js';
import { DomainError } from '../../../src/domain/shared/domain-error.js';
import { CurrencyMismatchError, Money } from '../../../src/domain/shared/money.js';

describe('Money', () => {
  it('adds and multiplies exactly using cents', () => {
    const price = Money.fromCents(10_995, 'USD');

    expect(price.multiply(3).amountInCents).toBe(32_985);
    expect(price.add(Money.fromCents(5, 'USD')).toDecimal()).toBe(110);
  });

  it('refuses to add different currencies', () => {
    expect(() => Money.fromCents(100, 'USD').add(Money.fromCents(100, 'COP'))).toThrow(
      CurrencyMismatchError,
    );
  });

  it.each([-1, 1.5])('refuses to multiply by %s', (factor) => {
    expect(() => Money.fromCents(100, 'USD').multiply(factor)).toThrow(DomainError);
  });

  it.each([
    { cents: -1, currency: 'USD' },
    { cents: 1.5, currency: 'USD' },
    { cents: 100, currency: 'usd' },
  ])('rejects $cents cents in "$currency"', ({ cents, currency }) => {
    expect(() => Money.fromCents(cents, currency)).toThrow(DomainError);
  });

  it('compares by amount and currency', () => {
    expect(Money.zero('USD').equals(Money.fromCents(0, 'USD'))).toBe(true);
    expect(Money.zero('USD').equals(Money.zero('COP'))).toBe(false);
  });
});

describe('Quantity', () => {
  it(`accepts 1 to ${String(MAX_UNITS_PER_PRODUCT)} units`, () => {
    expect(Quantity.create(1).value).toBe(1);
    expect(Quantity.create(MAX_UNITS_PER_PRODUCT).value).toBe(MAX_UNITS_PER_PRODUCT);
  });

  it.each([0, -1, 11, 2.5])('rejects %s', (value) => {
    expect(() => Quantity.create(value)).toThrow(DomainError);
  });

  it('adds quantities within the limit', () => {
    expect(Quantity.create(4).add(Quantity.create(6)).value).toBe(10);
    expect(() => Quantity.create(4).add(Quantity.create(7))).toThrow(DomainError);
    expect(Quantity.create(2).equals(Quantity.create(2))).toBe(true);
  });
});

describe('identifiers', () => {
  it('generates and validates cart ids', () => {
    const generated = CartId.generate();
    const parsed = CartId.create(generated.value.toUpperCase());

    expect(parsed.equals(generated)).toBe(true);
    expect(parsed.toString()).toBe(generated.value);
    expect(() => CartId.create('not-a-uuid')).toThrow(DomainError);
  });

  it('CustomerId accepts only positive integers', () => {
    expect(CustomerId.create(5).equals(CustomerId.create(5))).toBe(true);
    expect(CustomerId.create(5).toString()).toBe('5');
    expect(() => CustomerId.create(0)).toThrow(DomainError);
    expect(() => CustomerId.create(1.5)).toThrow(DomainError);
  });

  it('ProductId accepts only positive integers', () => {
    expect(ProductId.create(5).equals(ProductId.create(5))).toBe(true);
    expect(ProductId.create(5).toString()).toBe('5');
    expect(() => ProductId.create(-2)).toThrow(DomainError);
  });
});
