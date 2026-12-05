import type { Clock, EventPublisher, ProductCatalog } from '../../src/application/ports.js';
import type { CartEvent } from '../../src/domain/cart/cart-events.js';
import type { ProductSnapshot } from '../../src/domain/cart/cart-item.js';
import type { CartRepository } from '../../src/domain/cart/cart-repository.js';
import { Cart } from '../../src/domain/cart/cart.js';
import type { CustomerId, ProductId } from '../../src/domain/cart/identifiers.js';
import { ConcurrentModificationError } from '../../src/shared/errors/app-error.js';

function copyOf(cart: Cart, version: number): Cart {
  return Cart.rehydrate({
    id: cart.id,
    customerId: cart.customerId,
    status: cart.status,
    currency: cart.currency,
    items: cart.lines,
    version,
    createdAt: cart.createdAt,
    updatedAt: cart.updatedAt,
    checkedOutAt: cart.checkedOutAt,
  });
}

/**
 * Fake repository that behaves like the real one: it stores copies (so changes are only
 * visible after save), enforces one active cart per customer and optimistic locking.
 */
export class InMemoryCartRepository implements CartRepository {
  private readonly carts = new Map<string, Cart>();

  public findActiveByCustomer(customerId: CustomerId): Promise<Cart | null> {
    const found = this.all().find(
      (cart) => cart.customerId.equals(customerId) && cart.status === 'ACTIVE',
    );
    return Promise.resolve(found ? copyOf(found, found.version) : null);
  }

  public findCheckedOutByCustomer(customerId: CustomerId): Promise<readonly Cart[]> {
    const history = this.all()
      .filter((cart) => cart.customerId.equals(customerId) && cart.status === 'CHECKED_OUT')
      .sort((a, b) => (b.checkedOutAt?.getTime() ?? 0) - (a.checkedOutAt?.getTime() ?? 0));
    return Promise.resolve(history.map((cart) => copyOf(cart, cart.version)));
  }

  public save(cart: Cart): Promise<void> {
    const storedVersion = this.carts.get(cart.id.value)?.version ?? 0;
    if (storedVersion !== cart.version || this.wouldDuplicateActiveCart(cart)) {
      return Promise.reject(new ConcurrentModificationError('Concurrent modification.'));
    }
    this.carts.set(cart.id.value, copyOf(cart, cart.version + 1));
    return Promise.resolve();
  }

  public get size(): number {
    return this.carts.size;
  }

  private wouldDuplicateActiveCart(cart: Cart): boolean {
    return (
      cart.version === 0 &&
      this.all().some(
        (other) => other.customerId.equals(cart.customerId) && other.status === 'ACTIVE',
      )
    );
  }

  private all(): Cart[] {
    return [...this.carts.values()];
  }
}

export class FakeProductCatalog implements ProductCatalog {
  public calls = 0;
  private readonly products = new Map<number, ProductSnapshot>();

  constructor(products: readonly ProductSnapshot[] = []) {
    for (const product of products) {
      this.products.set(product.productId.value, product);
    }
  }

  public findProduct(productId: ProductId): Promise<ProductSnapshot | null> {
    this.calls++;
    return Promise.resolve(this.products.get(productId.value) ?? null);
  }
}

export class RecordingEventPublisher implements EventPublisher {
  public readonly published: CartEvent[] = [];

  public publish(events: readonly CartEvent[]): Promise<void> {
    this.published.push(...events);
    return Promise.resolve();
  }

  public types(): string[] {
    return this.published.map((event) => event.type);
  }
}

export class FixedClock implements Clock {
  constructor(private current: Date) {}

  public now(): Date {
    return this.current;
  }

  public advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}
