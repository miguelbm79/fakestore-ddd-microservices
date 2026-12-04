import type { ProductRepository, SortOrder } from '../../domain/product/product-repository.js';
import { toProductDto, type ProductDto } from './product-dto.js';

export interface ListProductsInput {
  readonly limit?: number | undefined;
  readonly sort?: SortOrder | undefined;
}

export class ListProductsUseCase {
  constructor(private readonly products: ProductRepository) {}

  public async execute(input: ListProductsInput = {}): Promise<ProductDto[]> {
    const products = await this.products.findAll(input);
    return products.map(toProductDto);
  }
}
