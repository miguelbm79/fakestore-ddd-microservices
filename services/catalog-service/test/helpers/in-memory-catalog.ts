import type { CatalogUseCases } from '../../src/application/catalog/catalog-use-cases.js';
import { GetProductUseCase } from '../../src/application/catalog/get-product.use-case.js';
import { ListCategoriesUseCase } from '../../src/application/catalog/list-categories.use-case.js';
import { ListProductsByCategoryUseCase } from '../../src/application/catalog/list-products-by-category.use-case.js';
import { ListProductsUseCase } from '../../src/application/catalog/list-products.use-case.js';
import { InMemoryCategoryRepository, InMemoryProductRepository } from './in-memory-repositories.js';

/** Use cases wired to in-memory repositories, for HTTP tests that do not need Fake Store. */
export function createInMemoryCatalog(): CatalogUseCases {
  const products = new InMemoryProductRepository();
  const categories = new InMemoryCategoryRepository();
  return {
    listProducts: new ListProductsUseCase(products),
    getProduct: new GetProductUseCase(products),
    listCategories: new ListCategoriesUseCase(categories),
    listProductsByCategory: new ListProductsByCategoryUseCase({ products, categories }),
  };
}
