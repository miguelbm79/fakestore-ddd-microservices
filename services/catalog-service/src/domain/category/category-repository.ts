import type { CategoryName } from './category-name.js';

/** Port (domain interface) to read the available product categories. */
export interface CategoryRepository {
  findAll(): Promise<readonly CategoryName[]>;
}
