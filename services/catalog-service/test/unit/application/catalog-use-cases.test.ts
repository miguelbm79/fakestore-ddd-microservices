import { describe, expect, it } from 'vitest';

import { GetProductUseCase } from '../../../src/application/catalog/get-product.use-case.js';
import { ListCategoriesUseCase } from '../../../src/application/catalog/list-categories.use-case.js';
import { ListProductsByCategoryUseCase } from '../../../src/application/catalog/list-products-by-category.use-case.js';
import { ListProductsUseCase } from '../../../src/application/catalog/list-products.use-case.js';
import { CategoryName } from '../../../src/domain/category/category-name.js';
import { Money } from '../../../src/domain/product/money.js';
import { NotFoundError } from '../../../src/shared/errors/app-error.js';
import { aProduct } from '../../fixtures/products.js';
import {
  InMemoryCategoryRepository,
  InMemoryProductRepository,
} from '../../helpers/in-memory-repositories.js';

const products = new InMemoryProductRepository([
  aProduct({ id: 1, category: 'electronics', price: Money.fromDecimal(109.95) }),
  aProduct({ id: 2, category: 'jewelery' }),
  aProduct({ id: 3, category: 'electronics' }),
]);
const categories = new InMemoryCategoryRepository(
  ['electronics', 'jewelery', "women's clothing"].map((name) => CategoryName.create(name)),
);

describe('ListProductsUseCase', () => {
  it('returns products as DTOs', async () => {
    const result = await new ListProductsUseCase(products).execute();

    expect(result.map((product) => product.id)).toEqual([1, 2, 3]);
    expect(result[0]?.price).toEqual({ amount: 109.95, amountInCents: 10995, currency: 'USD' });
  });

  it('passes limit and sort to the repository', async () => {
    const result = await new ListProductsUseCase(products).execute({ limit: 2, sort: 'desc' });

    expect(result.map((product) => product.id)).toEqual([3, 2]);
  });
});

describe('GetProductUseCase', () => {
  it('returns the product', async () => {
    const result = await new GetProductUseCase(products).execute({ id: 2 });

    expect(result.id).toBe(2);
    expect(result.category).toBe('jewelery');
  });

  it('throws NotFoundError when the product does not exist', async () => {
    await expect(new GetProductUseCase(products).execute({ id: 99 })).rejects.toThrow(
      NotFoundError,
    );
  });
});

describe('ListCategoriesUseCase', () => {
  it('returns the category names', async () => {
    const result = await new ListCategoriesUseCase(categories).execute();

    expect(result).toEqual(['electronics', 'jewelery', "women's clothing"]);
  });
});

describe('ListProductsByCategoryUseCase', () => {
  const useCase = new ListProductsByCategoryUseCase({ products, categories });

  it('returns only products of the category, accepting any letter case', async () => {
    const result = await useCase.execute({ category: 'Electronics' });

    expect(result.map((product) => product.id)).toEqual([1, 3]);
  });

  it('returns an empty list for a known category without products', async () => {
    const result = await useCase.execute({ category: "women's clothing" });

    expect(result).toEqual([]);
  });

  it('throws NotFoundError for an unknown category', async () => {
    await expect(useCase.execute({ category: 'toys' })).rejects.toThrow(
      'Category "toys" does not exist.',
    );
  });
});
