import { ProductId } from '../../domain/product/product-id.js';
import type { ProductRepository } from '../../domain/product/product-repository.js';
import { NotFoundError } from '../../shared/errors/app-error.js';
import { toProductDto, type ProductDto } from './product-dto.js';

export interface GetProductInput {
  readonly id: number;
}

export class GetProductUseCase {
  constructor(private readonly products: ProductRepository) {}

  public async execute(input: GetProductInput): Promise<ProductDto> {
    const id = ProductId.create(input.id);
    const product = await this.products.findById(id);

    if (!product) {
      throw new NotFoundError(`Product ${id.toString()} was not found.`);
    }
    return toProductDto(product);
  }
}
