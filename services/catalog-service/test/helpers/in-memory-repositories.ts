import type { CategoryName } from '../../src/domain/category/category-name.js';
import type { CategoryRepository } from '../../src/domain/category/category-repository.js';
import type { Product } from '../../src/domain/product/product.js';
import type { ProductId } from '../../src/domain/product/product-id.js';
import type {
  ProductQuery,
  ProductRepository,
} from '../../src/domain/product/product-repository.js';

function applyQuery(products: readonly Product[], { limit, sort }: ProductQuery): Product[] {
  const sorted = [...products].sort((a, b) =>
    sort === 'desc' ? b.id.value - a.id.value : a.id.value - b.id.value,
  );
  return limit === undefined ? sorted : sorted.slice(0, limit);
}

/** Fake implementation of the port: fast, deterministic, no network. */
export class InMemoryProductRepository implements ProductRepository {
  constructor(private readonly products: readonly Product[] = []) {}

  public findAll(query: ProductQuery): Promise<readonly Product[]> {
    return Promise.resolve(applyQuery(this.products, query));
  }

  public findById(id: ProductId): Promise<Product | null> {
    return Promise.resolve(this.products.find((product) => product.id.equals(id)) ?? null);
  }

  public findByCategory(category: CategoryName, query: ProductQuery): Promise<readonly Product[]> {
    const inCategory = this.products.filter((product) => product.belongsTo(category));
    return Promise.resolve(applyQuery(inCategory, query));
  }
}

export class InMemoryCategoryRepository implements CategoryRepository {
  constructor(private readonly categories: readonly CategoryName[] = []) {}

  public findAll(): Promise<readonly CategoryName[]> {
    return Promise.resolve(this.categories);
  }
}
