import { z } from 'zod';

import { CategoryName } from '../../domain/category/category-name.js';
import { Money } from '../../domain/product/money.js';
import { Product } from '../../domain/product/product.js';
import { ProductId } from '../../domain/product/product-id.js';
import { Rating } from '../../domain/product/rating.js';
import { DomainError } from '../../domain/shared/domain-error.js';
import { fakeStoreProductSchema, type FakeStoreProduct } from './fake-store-schemas.js';

/** Fake Store does not send a currency; its prices are in US dollars. */
const FAKE_STORE_CURRENCY = 'USD';

export type Translation<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

function translate<T>(build: () => T): Translation<T> {
  try {
    return { ok: true, value: build() };
  } catch (error) {
    if (error instanceof DomainError) {
      return { ok: false, reason: error.message };
    }
    throw error;
  }
}

function toDomainProduct(raw: FakeStoreProduct): Product {
  return Product.create({
    id: ProductId.create(raw.id),
    title: raw.title,
    description: raw.description,
    price: Money.fromDecimal(raw.price, FAKE_STORE_CURRENCY),
    category: CategoryName.create(raw.category),
    imageUrl: raw.image,
    rating: raw.rating ? Rating.create(raw.rating.rate, raw.rating.count) : Rating.none(),
  });
}

/**
 * Anti-corruption layer: converts Fake Store's representation into our domain model.
 * Returns a result instead of throwing, so callers decide whether a bad item is
 * fatal (a single product) or skippable (one item in a list).
 */
export function translateProduct(raw: unknown): Translation<Product> {
  const parsed = fakeStoreProductSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: z.prettifyError(parsed.error) };
  }
  return translate(() => toDomainProduct(parsed.data));
}

export function translateCategory(raw: unknown): Translation<CategoryName> {
  if (typeof raw !== 'string') {
    return { ok: false, reason: `Category must be a string, received ${typeof raw}.` };
  }
  return translate(() => CategoryName.create(raw));
}
