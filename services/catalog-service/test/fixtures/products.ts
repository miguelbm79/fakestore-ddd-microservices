import { CategoryName } from '../../src/domain/category/category-name.js';
import { Money } from '../../src/domain/product/money.js';
import { Product, type ProductProps } from '../../src/domain/product/product.js';
import { ProductId } from '../../src/domain/product/product-id.js';
import { Rating } from '../../src/domain/product/rating.js';

/** Test data builder: valid defaults, override only what a test cares about. */
export function aProduct(
  overrides: Partial<Omit<ProductProps, 'id' | 'category'>> & {
    id?: number;
    category?: string;
  } = {},
): Product {
  const { id = 1, category = 'electronics', ...rest } = overrides;
  return Product.create({
    id: ProductId.create(id),
    title: 'Test product',
    description: 'A product used in tests.',
    price: Money.fromDecimal(10.5),
    category: CategoryName.create(category),
    imageUrl: 'https://fakestoreapi.com/img/test.png',
    rating: Rating.create(4, 10),
    ...rest,
  });
}
