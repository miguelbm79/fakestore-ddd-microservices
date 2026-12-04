import type { CategoryName } from '../category/category-name.js';
import type { Product } from './product.js';
import type { ProductId } from './product-id.js';

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export interface ProductQuery {
  readonly limit?: number | undefined;
  readonly sort?: SortOrder | undefined;
}

/**
 * Port (domain interface). The domain says WHAT it needs; the infrastructure layer
 * decides HOW (Fake Store API today, a database tomorrow).
 */
export interface ProductRepository {
  findAll(query: ProductQuery): Promise<readonly Product[]>;
  findById(id: ProductId): Promise<Product | null>;
  findByCategory(category: CategoryName, query: ProductQuery): Promise<readonly Product[]>;
}
