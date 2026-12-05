import { CustomerId, ProductId } from '../../domain/cart/identifiers.js';
import { Quantity } from '../../domain/cart/quantity.js';
import { loadActiveCart, saveAndPublish, type CartDependencies } from './cart-dependencies.js';
import type { CartView } from './cart-view.js';

export interface CustomerInput {
  readonly customerId: number;
}

export interface ChangeItemQuantityInput extends CustomerInput {
  readonly productId: number;
  readonly quantity: number;
}

export interface RemoveItemInput extends CustomerInput {
  readonly productId: number;
}

/**
 * Commands that change an existing active cart. Each one follows the same steps:
 * load the aggregate, ask it to change (it enforces the rules), save, publish events.
 */
export class ChangeItemQuantityUseCase {
  constructor(private readonly deps: CartDependencies) {}

  public async execute(input: ChangeItemQuantityInput): Promise<CartView> {
    const cart = await loadActiveCart(this.deps.carts, CustomerId.create(input.customerId));
    cart.changeItemQuantity(
      ProductId.create(input.productId),
      Quantity.create(input.quantity),
      this.deps.clock.now(),
    );
    return saveAndPublish(this.deps, cart);
  }
}

export class RemoveItemFromCartUseCase {
  constructor(private readonly deps: CartDependencies) {}

  public async execute(input: RemoveItemInput): Promise<CartView> {
    const cart = await loadActiveCart(this.deps.carts, CustomerId.create(input.customerId));
    cart.removeItem(ProductId.create(input.productId), this.deps.clock.now());
    return saveAndPublish(this.deps, cart);
  }
}

export class ClearCartUseCase {
  constructor(private readonly deps: CartDependencies) {}

  public async execute(input: CustomerInput): Promise<CartView> {
    const cart = await loadActiveCart(this.deps.carts, CustomerId.create(input.customerId));
    cart.clear(this.deps.clock.now());
    return saveAndPublish(this.deps, cart);
  }
}

export class CheckoutCartUseCase {
  constructor(private readonly deps: CartDependencies) {}

  public async execute(input: CustomerInput): Promise<CartView> {
    const cart = await loadActiveCart(this.deps.carts, CustomerId.create(input.customerId));
    cart.checkout(this.deps.clock.now());
    return saveAndPublish(this.deps, cart);
  }
}
