import { NotFoundError } from '@fakestore/service-kit/errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CartUseCases } from '../../../src/application/cart/cart-use-cases.js';
import { createCartUseCases } from '../../../src/application/cart/create-cart-use-cases.js';
import { EmptyCartCheckoutError } from '../../../src/domain/cart/cart-errors.js';
import { ConcurrentModificationError } from '../../../src/domain/cart/cart-repository.js';
import { InvalidQuantityError } from '../../../src/domain/cart/quantity.js';
import { aProduct, NOW } from '../../fixtures/cart-fixtures.js';
import {
  FakeProductCatalog,
  FixedClock,
  InMemoryCartRepository,
  RecordingEventPublisher,
} from '../../helpers/cart-test-doubles.js';

const CUSTOMER = 7;
const BACKPACK = aProduct({ id: 1, priceInCents: 10_995, title: 'Backpack' });
const BRACELET = aProduct({ id: 5, priceInCents: 69_500, title: 'Bracelet' });

describe('cart use cases', () => {
  let carts: InMemoryCartRepository;
  let catalog: FakeProductCatalog;
  let events: RecordingEventPublisher;
  let clock: FixedClock;
  let useCases: CartUseCases;

  beforeEach(() => {
    carts = new InMemoryCartRepository();
    catalog = new FakeProductCatalog([BACKPACK, BRACELET]);
    events = new RecordingEventPublisher();
    clock = new FixedClock(NOW);
    useCases = createCartUseCases({ carts, catalog, events, clock });
  });

  async function addBackpacks(quantity = 2): Promise<void> {
    await useCases.addItem.execute({ customerId: CUSTOMER, productId: 1, quantity });
  }

  describe('add item', () => {
    it('creates the cart on first use, with the price taken from the catalog', async () => {
      const view = await useCases.addItem.execute({
        customerId: CUSTOMER,
        productId: 1,
        quantity: 2,
      });

      expect(view).toMatchObject({
        customerId: CUSTOMER,
        status: 'ACTIVE',
        totalQuantity: 2,
        total: { amount: 219.9, amountInCents: 21_990, currency: 'USD' },
        checkedOutAt: null,
      });
      expect(view.items[0]).toMatchObject({ productId: 1, title: 'Backpack', quantity: 2 });
      expect(events.types()).toEqual(['CartCreated', 'CartItemAdded']);
    });

    it('adds to the existing active cart', async () => {
      await addBackpacks();
      clock.advanceMinutes(1);

      const view = await useCases.addItem.execute({
        customerId: CUSTOMER,
        productId: 5,
        quantity: 1,
      });

      expect(view.items).toHaveLength(2);
      expect(view.total.amountInCents).toBe(21_990 + 69_500);
      expect(carts.size).toBe(1);
    });

    it('fails with NotFoundError for a product the catalog does not know', async () => {
      await expect(
        useCases.addItem.execute({ customerId: CUSTOMER, productId: 99, quantity: 1 }),
      ).rejects.toThrow(NotFoundError);
      expect(carts.size).toBe(0);
      expect(events.published).toEqual([]);
    });

    it('validates the quantity before calling the catalog', async () => {
      await expect(
        useCases.addItem.execute({ customerId: CUSTOMER, productId: 1, quantity: 11 }),
      ).rejects.toThrow(InvalidQuantityError);
      expect(catalog.calls).toBe(0);
    });
  });

  describe('commands on the active cart', () => {
    it('changes the quantity of an item', async () => {
      await addBackpacks(2);

      const view = await useCases.changeItemQuantity.execute({
        customerId: CUSTOMER,
        productId: 1,
        quantity: 5,
      });

      expect(view.totalQuantity).toBe(5);
    });

    it('removes an item and clears the cart', async () => {
      await addBackpacks();
      await useCases.addItem.execute({ customerId: CUSTOMER, productId: 5, quantity: 1 });

      const afterRemove = await useCases.removeItem.execute({ customerId: CUSTOMER, productId: 1 });
      const afterClear = await useCases.clearCart.execute({ customerId: CUSTOMER });

      expect(afterRemove.items.map((item) => item.productId)).toEqual([5]);
      expect(afterClear.items).toEqual([]);
    });

    it('fails with NotFoundError when the customer has no active cart', async () => {
      await expect(useCases.getActiveCart.execute({ customerId: CUSTOMER })).rejects.toThrow(
        'The customer has no active cart.',
      );
      await expect(useCases.clearCart.execute({ customerId: CUSTOMER })).rejects.toThrow(
        NotFoundError,
      );
    });
  });

  describe('checkout and history', () => {
    it('checks out the cart, and the next item starts a new cart', async () => {
      await addBackpacks();
      clock.advanceMinutes(5);

      const order = await useCases.checkout.execute({ customerId: CUSTOMER });
      await useCases.addItem.execute({ customerId: CUSTOMER, productId: 5, quantity: 1 });
      const active = await useCases.getActiveCart.execute({ customerId: CUSTOMER });
      const history = await useCases.listOrderHistory.execute({ customerId: CUSTOMER });

      expect(order.status).toBe('CHECKED_OUT');
      expect(order.checkedOutAt).toBe('2026-12-05T10:05:00.000Z');
      expect(active.id).not.toBe(order.id);
      expect(history.map((cart) => cart.id)).toEqual([order.id]);
      expect(events.types()).toContain('CartCheckedOut');
    });

    it('refuses to check out an empty cart', async () => {
      await addBackpacks();
      await useCases.clearCart.execute({ customerId: CUSTOMER });

      await expect(useCases.checkout.execute({ customerId: CUSTOMER })).rejects.toThrow(
        EmptyCartCheckoutError,
      );
    });
  });

  it('does not publish events when saving fails', async () => {
    vi.spyOn(carts, 'save').mockRejectedValueOnce(new ConcurrentModificationError('Conflict.'));

    await expect(addBackpacks()).rejects.toThrow(ConcurrentModificationError);
    expect(events.published).toEqual([]);
  });
});
