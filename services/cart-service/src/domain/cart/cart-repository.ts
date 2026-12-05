import type { Cart } from './cart.js';
import type { CustomerId } from './identifiers.js';

/** Port: persistence of whole Cart aggregates (never of single items). */
export interface CartRepository {
  findActiveByCustomer(customerId: CustomerId): Promise<Cart | null>;
  /** Checked-out carts of a customer, most recent first (order history). */
  findCheckedOutByCustomer(customerId: CustomerId): Promise<readonly Cart[]>;
  /**
   * Inserts a new cart or updates an existing one. Fails with a conflict if someone else
   * saved the same cart since it was loaded (optimistic locking).
   */
  save(cart: Cart): Promise<void>;
}
