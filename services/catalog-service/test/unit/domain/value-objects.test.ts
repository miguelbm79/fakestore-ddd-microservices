import { describe, expect, it } from 'vitest';

import { CategoryName } from '../../../src/domain/category/category-name.js';
import { Money } from '../../../src/domain/product/money.js';
import { ProductId } from '../../../src/domain/product/product-id.js';
import { Rating } from '../../../src/domain/product/rating.js';
import { DomainError } from '../../../src/domain/shared/domain-error.js';

describe('ProductId', () => {
  it('accepts positive integers', () => {
    expect(ProductId.create(7).value).toBe(7);
  });

  it.each([0, -1, 1.5, Number.NaN])('rejects %s', (value) => {
    expect(() => ProductId.create(value)).toThrow(DomainError);
  });

  it('compares by value', () => {
    expect(ProductId.create(3).equals(ProductId.create(3))).toBe(true);
    expect(ProductId.create(3).equals(ProductId.create(4))).toBe(false);
    expect(ProductId.create(3).toString()).toBe('3');
  });
});

describe('Money', () => {
  it('stores decimal prices as integer cents without floating point errors', () => {
    const price = Money.fromDecimal(109.95);

    expect(price.amountInCents).toBe(10995);
    expect(price.toDecimal()).toBeCloseTo(109.95, 10);
    expect(price.currency).toBe('USD');
  });

  it('accepts whole numbers', () => {
    expect(Money.fromDecimal(695).amountInCents).toBe(69500);
  });

  it.each([-1, Number.POSITIVE_INFINITY, Number.NaN])('rejects the decimal amount %s', (amount) => {
    expect(() => Money.fromDecimal(amount)).toThrow(DomainError);
  });

  it('rejects more than two decimals', () => {
    expect(() => Money.fromDecimal(10.555)).toThrow(/two decimals/);
  });

  it.each([-1, 1.5])('rejects %s cents', (cents) => {
    expect(() => Money.fromCents(cents)).toThrow(DomainError);
  });

  it.each(['usd', 'US', 'DOLLAR'])('rejects the currency "%s"', (currency) => {
    expect(() => Money.fromCents(100, currency)).toThrow(/ISO 4217/);
  });

  it('compares by amount and currency', () => {
    expect(Money.fromCents(100).equals(Money.fromDecimal(1))).toBe(true);
    expect(Money.fromCents(100).equals(Money.fromCents(101))).toBe(false);
    expect(Money.fromCents(100, 'USD').equals(Money.fromCents(100, 'COP'))).toBe(false);
  });
});

describe('Rating', () => {
  it('accepts rates between 0 and 5', () => {
    const rating = Rating.create(3.9, 120);

    expect(rating.rate).toBeCloseTo(3.9, 10);
    expect(rating.count).toBe(120);
  });

  it.each([
    { rate: -0.1, count: 1 },
    { rate: 5.1, count: 1 },
    { rate: Number.NaN, count: 1 },
    { rate: 4, count: -1 },
    { rate: 4, count: 2.5 },
  ])('rejects rate $rate with count $count', ({ rate, count }) => {
    expect(() => Rating.create(rate, count)).toThrow(DomainError);
  });

  it('represents a product without ratings', () => {
    expect(Rating.none().equals(Rating.create(0, 0))).toBe(true);
  });
});

describe('CategoryName', () => {
  it('normalizes case and surrounding spaces', () => {
    const category = CategoryName.create("  Men's Clothing ");

    expect(category.value).toBe("men's clothing");
    expect(category.equals(CategoryName.create("men's clothing"))).toBe(true);
    expect(category.toString()).toBe("men's clothing");
  });

  it.each(['', '   ', 'x'.repeat(51)])('rejects "%s"', (raw) => {
    expect(() => CategoryName.create(raw)).toThrow(DomainError);
  });
});
