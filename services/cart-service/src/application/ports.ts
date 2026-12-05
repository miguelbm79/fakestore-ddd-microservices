import type { CartEvent } from '../domain/cart/cart-events.js';
import type { ProductSnapshot } from '../domain/cart/cart-item.js';
import type { ProductId } from '../domain/cart/identifiers.js';

/**
 * Outbound ports of the application layer. Use cases depend on these interfaces;
 * adapters in the infrastructure layer implement them.
 */

/** Gives the cart what it needs to know about a product from the catalog context. */
export interface ProductCatalog {
  /** Resolves null when the product does not exist. */
  findProduct(productId: ProductId): Promise<ProductSnapshot | null>;
}

/** Hands domain events to whoever is interested, after the cart was saved. */
export interface EventPublisher {
  publish(events: readonly CartEvent[]): Promise<void>;
}

/** Abstracts "now" so tests control time instead of depending on the real clock. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
