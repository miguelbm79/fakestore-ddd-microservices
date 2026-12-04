import { CategoryName } from '../../domain/category/category-name.js';
import type { CategoryRepository } from '../../domain/category/category-repository.js';
import type { ProductRepository, SortOrder } from '../../domain/product/product-repository.js';
import { NotFoundError } from '../../shared/errors/app-error.js';
import { toProductDto, type ProductDto } from './product-dto.js';

export interface ListProductsByCategoryInput {
  readonly category: string;
  readonly limit?: number | undefined;
  readonly sort?: SortOrder | undefined;
}

export interface ListProductsByCategoryDependencies {
  readonly products: ProductRepository;
  readonly categories: CategoryRepository;
}

export class ListProductsByCategoryUseCase {
  constructor(private readonly dependencies: ListProductsByCategoryDependencies) {}

  public async execute({
    category,
    limit,
    sort,
  }: ListProductsByCategoryInput): Promise<ProductDto[]> {
    const categoryName = CategoryName.create(category);
    await this.ensureCategoryExists(categoryName);

    const products = await this.dependencies.products.findByCategory(categoryName, { limit, sort });
    return products.map(toProductDto);
  }

  /**
   * Fake Store answers an unknown category with an empty list. We make that case explicit:
   * an unknown category is a 404, while a known category without products is an empty list.
   */
  private async ensureCategoryExists(categoryName: CategoryName): Promise<void> {
    const categories = await this.dependencies.categories.findAll();
    if (!categories.some((existing) => existing.equals(categoryName))) {
      throw new NotFoundError(`Category "${categoryName.value}" does not exist.`);
    }
  }
}
