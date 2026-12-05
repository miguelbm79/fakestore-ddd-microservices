import type { ProductSnapshot } from '../../domain/cart/cart-item.js';
import { Cart } from '../../domain/cart/cart.js';
import { CustomerId, ProductId } from '../../domain/cart/identifiers.js';
import { Quantity } from '../../domain/cart/quantity.js';
import { NotFoundError } from '../../shared/errors/app-error.js';
import type { ProductCatalog } from '../ports.js';
import { saveAndPublish, type CartDependencies } from './cart-dependencies.js';
import type { CartView } from './cart-view.js';

export interface AddItemToCartInput {
  readonly customerId: number;
  readonly productId: number;
  readonly quantity: number;
}

export interface AddItemToCartDependencies extends CartDependencies {
  readonly catalog: ProductCatalog;
}

/**
 * Adds a product to the customer's active cart, creating the cart if needed.
 * The product price comes from the catalog service, never from the client.
 */
export class AddItemToCartUseCase {
  constructor(private readonly deps: AddItemToCartDependencies) {}

  public async execute(input: AddItemToCartInput): Promise<CartView> {
    const customerId = CustomerId.create(input.customerId);
    const quantity = Quantity.create(input.quantity);
    const product = await this.findProduct(ProductId.create(input.productId));

    const now = this.deps.clock.now();
    const cart =
      (await this.deps.carts.findActiveByCustomer(customerId)) ??
      Cart.create({ customerId, currency: product.unitPrice.currency, now });

    cart.addItem(product, quantity, now);
    return saveAndPublish(this.deps, cart);
  }

  private async findProduct(productId: ProductId): Promise<ProductSnapshot> {
    const product = await this.deps.catalog.findProduct(productId);
    if (!product) {
      throw new NotFoundError(`Product ${productId.toString()} was not found.`);
    }
    return product;
  }
}
