import type { Product } from '../../domain/product/product.js';

/**
 * Data Transfer Object: the shape the outside world sees.
 * Keeping it separate from the entity lets the domain evolve without breaking clients.
 */
export interface ProductDto {
  readonly id: number;
  readonly title: string;
  readonly description: string;
  readonly price: {
    readonly amount: number;
    readonly amountInCents: number;
    readonly currency: string;
  };
  readonly category: string;
  readonly image: string;
  readonly rating: {
    readonly rate: number;
    readonly count: number;
  };
}

export function toProductDto(product: Product): ProductDto {
  return {
    id: product.id.value,
    title: product.title,
    description: product.description,
    price: {
      amount: product.price.toDecimal(),
      amountInCents: product.price.amountInCents,
      currency: product.price.currency,
    },
    category: product.category.value,
    image: product.imageUrl,
    rating: { rate: product.rating.rate, count: product.rating.count },
  };
}
