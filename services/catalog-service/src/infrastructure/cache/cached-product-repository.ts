import type { CategoryName } from '../../domain/category/category-name.js';
import type { Product } from '../../domain/product/product.js';
import type { ProductId } from '../../domain/product/product-id.js';
import type { ProductQuery, ProductRepository } from '../../domain/product/product-repository.js';
import { TtlCache, type TtlCacheOptions } from './ttl-cache.js';

function listKey(scope: string, { limit, sort }: ProductQuery): string {
  return `${scope}|limit=${limit ?? 'all'}|sort=${sort ?? 'asc'}`;
}

/**
 * Decorator pattern: same interface as the repository it wraps, plus caching.
 * Use cases do not know (or care) whether the data comes from the cache or the network.
 */
export class CachedProductRepository implements ProductRepository {
  private readonly lists: TtlCache<readonly Product[]>;
  private readonly byId: TtlCache<Product | null>;

  constructor(
    private readonly inner: ProductRepository,
    options: TtlCacheOptions,
  ) {
    this.lists = new TtlCache(options);
    this.byId = new TtlCache(options);
  }

  public findAll(query: ProductQuery): Promise<readonly Product[]> {
    return this.lists.getOrLoad(listKey('all', query), () => this.inner.findAll(query));
  }

  public findByCategory(category: CategoryName, query: ProductQuery): Promise<readonly Product[]> {
    return this.lists.getOrLoad(listKey(`category:${category.value}`, query), () =>
      this.inner.findByCategory(category, query),
    );
  }

  public findById(id: ProductId): Promise<Product | null> {
    return this.byId.getOrLoad(id.toString(), () => this.inner.findById(id));
  }
}
