import { describe, expect, it } from 'vitest';
import type { LocationQuery } from 'vue-router';

import {
  applyFilters,
  type CatalogFilters,
  DEFAULT_FILTERS,
  hasActiveFilters,
  parseFilters,
  priceCeiling,
  toQuery,
} from '@/features/catalog/catalog-filters';

import { money, product, PRODUCTS } from '../helpers/fixtures';

describe('parseFilters', () => {
  it('uses the defaults for an empty query', () => {
    expect(parseFilters({})).toEqual(DEFAULT_FILTERS);
  });

  it('reads category, sort and max price', () => {
    expect(parseFilters({ category: 'jewelery', sort: 'price-desc', maxPrice: '120' })).toEqual({
      category: 'jewelery',
      sort: 'price-desc',
      maxPrice: 120,
    });
  });

  it.each<{ name: string; query: LocationQuery; expected: CatalogFilters }>([
    { name: 'an unknown sort', query: { sort: 'cheapest' }, expected: DEFAULT_FILTERS },
    { name: 'a negative price', query: { maxPrice: '-5' }, expected: DEFAULT_FILTERS },
    { name: 'a non numeric price', query: { maxPrice: 'abc' }, expected: DEFAULT_FILTERS },
    { name: 'a blank category', query: { category: '  ' }, expected: DEFAULT_FILTERS },
  ])('ignores $name instead of failing', ({ query, expected }) => {
    expect(parseFilters(query)).toEqual(expected);
  });

  it('takes the first value of repeated parameters', () => {
    expect(parseFilters({ category: ['electronics', 'jewelery'] }).category).toBe('electronics');
  });
});

describe('toQuery', () => {
  it('leaves defaults out of the URL', () => {
    expect(toQuery(DEFAULT_FILTERS)).toEqual({});
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
  });

  it('round-trips through parseFilters', () => {
    const filters = { category: "men's clothing", sort: 'rating', maxPrice: 50 } as const;

    expect(parseFilters(toQuery(filters) as Record<string, string>)).toEqual(filters);
    expect(hasActiveFilters(filters)).toBe(true);
  });
});

describe('applyFilters', () => {
  const ids = (products: { id: number }[]): number[] => products.map((p) => p.id);

  it('keeps the catalog order (by id) for "featured"', () => {
    expect(ids(applyFilters([...PRODUCTS].reverse(), DEFAULT_FILTERS))).toEqual([1, 5, 9]);
  });

  it('sorts by price in both directions', () => {
    expect(ids(applyFilters(PRODUCTS, { ...DEFAULT_FILTERS, sort: 'price-asc' }))).toEqual([
      9, 1, 5,
    ]);
    expect(ids(applyFilters(PRODUCTS, { ...DEFAULT_FILTERS, sort: 'price-desc' }))).toEqual([
      5, 1, 9,
    ]);
  });

  it('sorts by rating, then by number of reviews', () => {
    const tied = [
      product(1, { rating: { rate: 4, count: 5 } }),
      product(2, { rating: { rate: 4, count: 50 } }),
    ];

    expect(ids(applyFilters(tied, { ...DEFAULT_FILTERS, sort: 'rating' }))).toEqual([2, 1]);
    expect(ids(applyFilters(PRODUCTS, { ...DEFAULT_FILTERS, sort: 'rating' }))).toEqual([5, 1, 9]);
  });

  it('drops products above the max price, comparing exact cents', () => {
    const edge = [product(1, { price: money(10_000) }), product(2, { price: money(10_001) })];

    expect(ids(applyFilters(edge, { ...DEFAULT_FILTERS, maxPrice: 100 }))).toEqual([1]);
  });

  it('does not modify the list it receives', () => {
    const input = [...PRODUCTS].reverse();
    applyFilters(input, { ...DEFAULT_FILTERS, sort: 'price-asc' });

    expect(ids(input)).toEqual([9, 5, 1]);
  });
});

describe('priceCeiling', () => {
  it('rounds the highest price up to the next 10', () => {
    expect(priceCeiling(PRODUCTS)).toBe(700);
  });

  it('never goes below one slider step', () => {
    expect(priceCeiling([])).toBe(10);
  });
});
