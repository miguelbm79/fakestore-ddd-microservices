import type { CategoryName } from '../../domain/category/category-name.js';
import type { CategoryRepository } from '../../domain/category/category-repository.js';
import { TtlCache, type TtlCacheOptions } from './ttl-cache.js';

const ALL_CATEGORIES_KEY = 'all';

/** Decorator that caches the category list, which almost never changes. */
export class CachedCategoryRepository implements CategoryRepository {
  private readonly cache: TtlCache<readonly CategoryName[]>;

  constructor(
    private readonly inner: CategoryRepository,
    options: TtlCacheOptions,
  ) {
    this.cache = new TtlCache(options);
  }

  public findAll(): Promise<readonly CategoryName[]> {
    return this.cache.getOrLoad(ALL_CATEGORIES_KEY, () => this.inner.findAll());
  }
}
