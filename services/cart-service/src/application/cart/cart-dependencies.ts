import type { CartRepository } from '../../domain/cart/cart-repository.js';
import type { Cart } from '../../domain/cart/cart.js';
import type { CustomerId } from '../../domain/cart/identifiers.js';
import { NotFoundError } from '../../shared/errors/app-error.js';
import type { Clock, EventPublisher } from '../ports.js';
import { toCartView, type CartView } from './cart-view.js';

export interface CartDependencies {
  readonly carts: CartRepository;
  readonly events: EventPublisher;
  readonly clock: Clock;
}

export async function loadActiveCart(carts: CartRepository, customerId: CustomerId): Promise<Cart> {
  const cart = await carts.findActiveByCustomer(customerId);
  if (!cart) {
    throw new NotFoundError('The customer has no active cart.');
  }
  return cart;
}

/**
 * The end of every command: persist the aggregate, then publish what happened.
 * Events are published only after the save succeeded, so listeners never react to
 * changes that were rolled back.
 */
export async function saveAndPublish(
  { carts, events }: CartDependencies,
  cart: Cart,
): Promise<CartView> {
  await carts.save(cart);
  await events.publish(cart.pullDomainEvents());
  return toCartView(cart);
}
