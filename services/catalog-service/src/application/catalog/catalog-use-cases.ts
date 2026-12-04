import type { GetProductUseCase } from './get-product.use-case.js';
import type { ListCategoriesUseCase } from './list-categories.use-case.js';
import type { ListProductsByCategoryUseCase } from './list-products-by-category.use-case.js';
import type { ListProductsUseCase } from './list-products.use-case.js';

/** Everything the catalog offers to the outside world (the application's inbound ports). */
export interface CatalogUseCases {
  readonly listProducts: ListProductsUseCase;
  readonly getProduct: GetProductUseCase;
  readonly listCategories: ListCategoriesUseCase;
  readonly listProductsByCategory: ListProductsByCategoryUseCase;
}
