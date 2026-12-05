import type { CartRepository } from '../../domain/cart/cart-repository.js';
import { CustomerId } from '../../domain/cart/identifiers.js';
import { loadActiveCart } from './cart-dependencies.js';
import type { CustomerInput } from './cart-commands.use-cases.js';
import { toCartView, type CartView } from './cart-view.js';

/** Queries read data and never change it (Command-Query Separation). */
export class GetActiveCartUseCase {
  constructor(private readonly carts: CartRepository) {}

  public async execute(input: CustomerInput): Promise<CartView> {
    const cart = await loadActiveCart(this.carts, CustomerId.create(input.customerId));
    return toCartView(cart);
  }
}

export class ListOrderHistoryUseCase {
  constructor(private readonly carts: CartRepository) {}

  public async execute(input: CustomerInput): Promise<CartView[]> {
    const carts = await this.carts.findCheckedOutByCustomer(CustomerId.create(input.customerId));
    return carts.map(toCartView);
  }
}
