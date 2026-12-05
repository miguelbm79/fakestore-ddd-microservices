import { Money, type Currency } from '../shared/money.js';
import {
  CartNotActiveError,
  CartProductLimitError,
  EmptyCartCheckoutError,
  ItemNotInCartError,
} from './cart-errors.js';
import type { CartEvent } from './cart-events.js';
import { CartItem, type ProductSnapshot } from './cart-item.js';
import { CartId, type CustomerId, type ProductId } from './identifiers.js';
import type { Quantity } from './quantity.js';

/** Business rule: a cart holds at most 20 different products. */
export const MAX_DISTINCT_PRODUCTS = 20;

export type CartStatus = 'ACTIVE' | 'CHECKED_OUT';

/** Full state of a cart, used to rebuild it from the database. */
export interface CartState {
  readonly id: CartId;
  readonly customerId: CustomerId;
  readonly status: CartStatus;
  readonly currency: Currency;
  readonly items: readonly CartItem[];
  /** Optimistic locking: incremented on every save; 0 means "never saved". */
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly checkedOutAt: Date | null;
}

export interface CreateCartInput {
  readonly customerId: CustomerId;
  readonly currency: Currency;
  readonly now: Date;
}

type EventDetails<E> = E extends CartEvent
  ? Omit<E, 'cartId' | 'customerId' | 'occurredAt'>
  : never;

/**
 * Aggregate root. Every change to a cart and its items goes through this class, so the
 * business rules (invariants) are checked in one place and can never be bypassed:
 * - only an ACTIVE cart can change;
 * - 1 to 10 units per product, at most 20 different products;
 * - all prices share the cart currency;
 * - an empty cart cannot be checked out.
 */
export class Cart {
  private readonly items = new Map<number, CartItem>();
  private readonly pendingEvents: CartEvent[] = [];
  #status: CartStatus;
  #updatedAt: Date;
  #checkedOutAt: Date | null;

  private constructor(private readonly state: CartState) {
    for (const item of state.items) {
      this.items.set(item.productId.value, item);
    }
    this.#status = state.status;
    this.#updatedAt = state.updatedAt;
    this.#checkedOutAt = state.checkedOutAt;
  }

  public static create({ customerId, currency, now }: CreateCartInput): Cart {
    const cart = new Cart({
      id: CartId.generate(),
      customerId,
      status: 'ACTIVE',
      currency,
      items: [],
      version: 0,
      createdAt: now,
      updatedAt: now,
      checkedOutAt: null,
    });
    cart.record({ type: 'CartCreated' }, now);
    return cart;
  }

  /** Rebuilds a cart that already exists. No events: nothing new happened. */
  public static rehydrate(state: CartState): Cart {
    return new Cart(state);
  }

  public addItem(product: ProductSnapshot, quantity: Quantity, now: Date): void {
    this.assertActive();
    Money.zero(this.state.currency).assertSameCurrency(product.unitPrice);

    const existing = this.items.get(product.productId.value);
    if (!existing && this.items.size >= MAX_DISTINCT_PRODUCTS) {
      throw new CartProductLimitError(MAX_DISTINCT_PRODUCTS);
    }
    const item = existing
      ? existing.mergeWith(product, quantity)
      : CartItem.create({ product, quantity, addedAt: now });

    this.items.set(product.productId.value, item);
    this.record(
      {
        type: 'CartItemAdded',
        productId: product.productId.value,
        quantity: item.quantity.value,
        unitPriceInCents: product.unitPrice.amountInCents,
      },
      now,
    );
  }

  public changeItemQuantity(productId: ProductId, quantity: Quantity, now: Date): void {
    this.assertActive();
    const item = this.getItem(productId);
    this.items.set(productId.value, item.withQuantity(quantity));
    this.record(
      { type: 'CartItemQuantityChanged', productId: productId.value, quantity: quantity.value },
      now,
    );
  }

  public removeItem(productId: ProductId, now: Date): void {
    this.assertActive();
    this.getItem(productId);
    this.items.delete(productId.value);
    this.record({ type: 'CartItemRemoved', productId: productId.value }, now);
  }

  public clear(now: Date): void {
    this.assertActive();
    if (this.isEmpty()) {
      return;
    }
    this.items.clear();
    this.record({ type: 'CartCleared' }, now);
  }

  public checkout(now: Date): void {
    this.assertActive();
    if (this.isEmpty()) {
      throw new EmptyCartCheckoutError();
    }
    this.#status = 'CHECKED_OUT';
    this.#checkedOutAt = now;
    const total = this.total();
    this.record(
      {
        type: 'CartCheckedOut',
        totalInCents: total.amountInCents,
        currency: total.currency,
        totalQuantity: this.totalQuantity(),
      },
      now,
    );
  }

  public total(): Money {
    return this.lines.reduce(
      (sum, item) => sum.add(item.subtotal()),
      Money.zero(this.state.currency),
    );
  }

  public totalQuantity(): number {
    return this.lines.reduce((sum, item) => sum + item.quantity.value, 0);
  }

  public isEmpty(): boolean {
    return this.items.size === 0;
  }

  /** Returns the events recorded since the last call and forgets them. */
  public pullDomainEvents(): CartEvent[] {
    return this.pendingEvents.splice(0, this.pendingEvents.length);
  }

  public get id(): CartId {
    return this.state.id;
  }

  public get customerId(): CustomerId {
    return this.state.customerId;
  }

  public get currency(): Currency {
    return this.state.currency;
  }

  public get version(): number {
    return this.state.version;
  }

  public get status(): CartStatus {
    return this.#status;
  }

  public get createdAt(): Date {
    return this.state.createdAt;
  }

  public get updatedAt(): Date {
    return this.#updatedAt;
  }

  public get checkedOutAt(): Date | null {
    return this.#checkedOutAt;
  }

  public get lines(): readonly CartItem[] {
    return [...this.items.values()];
  }

  private getItem(productId: ProductId): CartItem {
    const item = this.items.get(productId.value);
    if (!item) {
      throw new ItemNotInCartError(productId);
    }
    return item;
  }

  private assertActive(): void {
    if (this.#status !== 'ACTIVE') {
      throw new CartNotActiveError(this.state.id);
    }
  }

  private record(details: EventDetails<CartEvent>, now: Date): void {
    this.#updatedAt = now;
    this.pendingEvents.push({
      ...details,
      cartId: this.state.id.value,
      customerId: this.state.customerId.value,
      occurredAt: now,
    });
  }
}
