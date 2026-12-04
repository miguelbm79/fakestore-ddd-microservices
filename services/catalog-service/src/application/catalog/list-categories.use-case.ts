import type { CategoryRepository } from '../../domain/category/category-repository.js';

export class ListCategoriesUseCase {
  constructor(private readonly categories: CategoryRepository) {}

  public async execute(): Promise<string[]> {
    const categories = await this.categories.findAll();
    return categories.map((category) => category.value);
  }
}
