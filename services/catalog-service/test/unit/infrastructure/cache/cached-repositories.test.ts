import { describe, expect, it, vi } from 'vitest';

import { CategoryName } from '../../../../src/domain/category/category-name.js';
import { ProductId } from '../../../../src/domain/product/product-id.js';
import { CachedCategoryRepository } from '../../../../src/infrastructure/cache/cached-category-repository.js';
import { CachedProductRepository } from '../../../../src/infrastructure/cache/cached-product-repository.js';
import { aProduct } from '../../../fixtures/products.js';
import { FakeClock } from '../../../helpers/fake-clock.js';
import {
  InMemoryCategoryRepository,
  InMemoryProductRepository,
} from '../../../helpers/in-memory-repositories.js';

const CACHE_OPTIONS = { ttlMs: 60_000, maxEntries: 50 };

function setup(): {
  inner: InMemoryProductRepository;
  cached: CachedProductRepository;
  clock: FakeClock;
} {
  const clock = new FakeClock();
  const inner = new InMemoryProductRepository([
    aProduct({ id: 1, category: 'electronics' }),
    aProduct({ id: 2, category: 'jewelery' }),
  ]);
  return {
    inner,
    clock,
    cached: new CachedProductRepository(inner, { ...CACHE_OPTIONS, now: clock.now }),
  };
}

describe('CachedProductRepository', () => {
  it('serves repeated list queries from the cache', async () => {
    const { inner, cached } = setup();
    const spy = vi.spyOn(inner, 'findAll');

    await cached.findAll({ limit: 1 });
    const second = await cached.findAll({ limit: 1 });

    expect(second).toHaveLength(1);
    expect(spy).toHaveBeenCalledOnce();
  });

  it('caches each combination of limit and sort separately', async () => {
    const { inner, cached } = setup();
    const spy = vi.spyOn(inner, 'findAll');

    await cached.findAll({ limit: 1 });
    await cached.findAll({ limit: 1, sort: 'desc' });
    await cached.findAll({});

    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('caches products by category', async () => {
    const { inner, cached } = setup();
    const spy = vi.spyOn(inner, 'findByCategory');
    const electronics = CategoryName.create('electronics');

    await cached.findByCategory(electronics, {});
    const result = await cached.findByCategory(electronics, {});

    expect(result.map((product) => product.id.value)).toEqual([1]);
    expect(spy).toHaveBeenCalledOnce();
  });

  it('caches lookups by id, including products that do not exist', async () => {
    const { inner, cached } = setup();
    const spy = vi.spyOn(inner, 'findById');

    await cached.findById(ProductId.create(1));
    await cached.findById(ProductId.create(1));
    await cached.findById(ProductId.create(99));
    const missing = await cached.findById(ProductId.create(99));

    expect(missing).toBeNull();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('reloads data after the TTL expires', async () => {
    const { inner, cached, clock } = setup();
    const spy = vi.spyOn(inner, 'findAll');

    await cached.findAll({});
    clock.advance(60_000);
    await cached.findAll({});

    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('CachedCategoryRepository', () => {
  it('serves the category list from the cache', async () => {
    const inner = new InMemoryCategoryRepository([CategoryName.create('electronics')]);
    const spy = vi.spyOn(inner, 'findAll');
    const cached = new CachedCategoryRepository(inner, CACHE_OPTIONS);

    await cached.findAll();
    const result = await cached.findAll();

    expect(result.map((category) => category.value)).toEqual(['electronics']);
    expect(spy).toHaveBeenCalledOnce();
  });
});
