import type { LocationQuery, LocationQueryRaw } from 'vue-router';

import type { Product } from '@/api/types';

export const SORT_OPTIONS = ['featured', 'price-asc', 'price-desc', 'rating'] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

/** Everything the catalog screen can filter by. It lives in the URL, so it can be shared. */
export interface CatalogFilters {
  readonly category: string | null;
  readonly sort: SortOption;
  /** Whole currency units; null = any price. */
  readonly maxPrice: number | null;
}

export const DEFAULT_FILTERS: CatalogFilters = { category: null, sort: 'featured', maxPrice: null };

const CENTS_PER_UNIT = 100;
const PRICE_STEP = 10;

function single(value: LocationQuery[string] | undefined): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' && first.trim() !== '' ? first.trim() : null;
}

function isSortOption(value: string | null): value is SortOption {
  return SORT_OPTIONS.includes(value as SortOption);
}

/** Reads filters from the query string, ignoring anything invalid instead of failing. */
export function parseFilters(query: LocationQuery): CatalogFilters {
  const sort = single(query.sort);
  const maxPrice = Number(single(query.maxPrice));

  return {
    category: single(query.category),
    sort: isSortOption(sort) ? sort : DEFAULT_FILTERS.sort,
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? Math.floor(maxPrice) : null,
  };
}

/** Writes filters to the query string, leaving defaults out to keep URLs short. */
export function toQuery(filters: CatalogFilters): LocationQueryRaw {
  return {
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.sort === DEFAULT_FILTERS.sort ? {} : { sort: filters.sort }),
    ...(filters.maxPrice === null ? {} : { maxPrice: String(filters.maxPrice) }),
  };
}

export function hasActiveFilters(filters: CatalogFilters): boolean {
  return Object.keys(toQuery(filters)).length > 0;
}

const COMPARATORS: Record<SortOption, (a: Product, b: Product) => number> = {
  featured: (a, b) => a.id - b.id,
  'price-asc': (a, b) => a.price.amountInCents - b.price.amountInCents || a.id - b.id,
  'price-desc': (a, b) => b.price.amountInCents - a.price.amountInCents || a.id - b.id,
  rating: (a, b) => b.rating.rate - a.rating.rate || b.rating.count - a.rating.count,
};

/**
 * Price filtering and sorting happen in the browser: the catalog API sorts by id only and
 * the whole catalog is small. The category filter is applied by the API.
 */
export function applyFilters(products: readonly Product[], filters: CatalogFilters): Product[] {
  const limitInCents = filters.maxPrice === null ? Infinity : filters.maxPrice * CENTS_PER_UNIT;
  return products
    .filter((product) => product.price.amountInCents <= limitInCents)
    .sort(COMPARATORS[filters.sort]);
}

/** Top of the price slider: the most expensive product, rounded up to the next 10. */
export function priceCeiling(products: readonly Product[]): number {
  const highest = Math.max(0, ...products.map((p) => p.price.amountInCents / CENTS_PER_UNIT));
  return Math.max(PRICE_STEP, Math.ceil(highest / PRICE_STEP) * PRICE_STEP);
}
