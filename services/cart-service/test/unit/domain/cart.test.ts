import { describe, expect, it } from 'vitest';

import {
  CartNotActiveError,
  CartProductLimitError,
  EmptyCartCheckoutError,
  ItemNotInCartError,
} from '../../../src/domain/cart/cart-errors.js';
import { Cart, MAX_DISTINCT_PRODUCTS } from '../../../src/domain/cart/cart.js';
import { CartId, CustomerId, ProductId } from '../../../src/domain/cart/identifiers.js';
import { InvalidQuantityError } from '../../../src/domain/cart/quantity.js';
import { CurrencyMismatchError } from '../../../src/domain/shared/money.js';
import {
  aCartWith,
  aProduct,
  anEmptyCart,
  LATER,
  NOW,
  quantity,
} from '../../fixtures/cart-fixtures.js';

describe('Cart', () => {
  describe('creation', () => {
    it('starts active and empty, and records CartCreated', () => {
      const cart = anEmptyCart(7);

      expect(cart.status).toBe('ACTIVE');
      expect(cart.isEmpty()).toBe(true);
      expect(cart.version).toBe(0);
      expect(cart.total().amountInCents).toBe(0);
      expect(cart.pullDomainEvents()).toEqual([
        { type: 'CartCreated', cartId: cart.id.value, customerId: 7, occurredAt: NOW },
      ]);
    });

    it('can be rebuilt from stored state without recording events', () => {
      const cart = Cart.rehydrate({
        id: CartId.create('6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f'),
        customerId: CustomerId.create(3),
        status: 'CHECKED_OUT',
        currency: 'USD',
        items: [],
        version: 4,
        createdAt: NOW,
        updatedAt: LATER,
        checkedOutAt: LATER,
      });

      expect(cart.status).toBe('CHECKED_OUT');
      expect(cart.version).toBe(4);
      expect(cart.checkedOutAt).toBe(LATER);
      expect(cart.createdAt).toBe(NOW);
      expect(cart.pullDomainEvents()).toEqual([]);
    });
  });

  describe('adding items', () => {
    it('adds a product with its price snapshot and computes totals', () => {
      const cart = anEmptyCart();

      cart.addItem(aProduct({ id: 1, priceInCents: 10_995 }), quantity(2), LATER);
      cart.addItem(aProduct({ id: 2, priceInCents: 500 }), quantity(1), LATER);

      expect(cart.lines).toHaveLength(2);
      expect(cart.total().amountInCents).toBe(22_490);
      expect(cart.totalQuantity()).toBe(3);
      expect(cart.updatedAt).toBe(LATER);
    });

    it('merges quantities when the same product is added again, keeping the newest price', () => {
      const cart = aCartWith({ product: aProduct({ id: 1, priceInCents: 1_000 }), units: 2 });

      cart.addItem(aProduct({ id: 1, priceInCents: 900 }), quantity(3), LATER);

      expect(cart.lines).toHaveLength(1);
      expect(cart.lines[0]?.quantity.value).toBe(5);
      expect(cart.lines[0]?.unitPrice.amountInCents).toBe(900);
      expect(cart.lines[0]?.addedAt).toBe(NOW);
    });

    it('records CartItemAdded with the resulting quantity', () => {
      const cart = aCartWith({ product: aProduct({ id: 1 }), units: 2 });

      cart.addItem(aProduct({ id: 1 }), quantity(1), LATER);

      expect(cart.pullDomainEvents()).toEqual([
        expect.objectContaining({ type: 'CartItemAdded', productId: 1, quantity: 3 }),
      ]);
    });

    it('rejects more than 10 units of the same product', () => {
      const cart = aCartWith({ product: aProduct({ id: 1 }), units: 8 });

      expect(() => {
        cart.addItem(aProduct({ id: 1 }), quantity(3), LATER);
      }).toThrow(InvalidQuantityError);
      expect(cart.lines[0]?.quantity.value).toBe(8);
    });

    it(`rejects more than ${String(MAX_DISTINCT_PRODUCTS)} different products`, () => {
      const cart = anEmptyCart();
      for (let id = 1; id <= MAX_DISTINCT_PRODUCTS; id++) {
        cart.addItem(aProduct({ id }), quantity(1), NOW);
      }

      expect(() => {
        cart.addItem(aProduct({ id: 99 }), quantity(1), NOW);
      }).toThrow(CartProductLimitError);
    });

    it('still accepts more units of a product already in a full cart', () => {
      const cart = anEmptyCart();
      for (let id = 1; id <= MAX_DISTINCT_PRODUCTS; id++) {
        cart.addItem(aProduct({ id }), quantity(1), NOW);
      }

      cart.addItem(aProduct({ id: 1 }), quantity(1), NOW);

      expect(cart.totalQuantity()).toBe(MAX_DISTINCT_PRODUCTS + 1);
    });

    it('rejects a product priced in another currency', () => {
      const cart = anEmptyCart();

      expect(() => {
        cart.addItem(aProduct({ currency: 'EUR' }), quantity(1), NOW);
      }).toThrow(CurrencyMismatchError);
    });
  });

  describe('changing and removing items', () => {
    it('changes the quantity of an item', () => {
      const cart = aCartWith({ product: aProduct({ id: 1 }), units: 1 });

      cart.changeItemQuantity(ProductId.create(1), quantity(4), LATER);

      expect(cart.totalQuantity()).toBe(4);
      expect(cart.pullDomainEvents()).toEqual([
        expect.objectContaining({ type: 'CartItemQuantityChanged', productId: 1, quantity: 4 }),
      ]);
    });

    it('removes an item', () => {
      const cart = aCartWith({ product: aProduct({ id: 1 }) }, { product: aProduct({ id: 2 }) });

      cart.removeItem(ProductId.create(1), LATER);

      expect(cart.lines.map((item) => item.productId.value)).toEqual([2]);
      expect(cart.pullDomainEvents()).toEqual([
        expect.objectContaining({ type: 'CartItemRemoved', productId: 1 }),
      ]);
    });

    it('fails when the product is not in the cart', () => {
      const cart = anEmptyCart();

      expect(() => {
        cart.removeItem(ProductId.create(5), LATER);
      }).toThrow(ItemNotInCartError);
      expect(() => {
        cart.changeItemQuantity(ProductId.create(5), quantity(1), LATER);
      }).toThrow(ItemNotInCartError);
    });

    it('clears all items', () => {
      const cart = aCartWith({ product: aProduct({ id: 1 }) }, { product: aProduct({ id: 2 }) });

      cart.clear(LATER);

      expect(cart.isEmpty()).toBe(true);
      expect(cart.pullDomainEvents()).toEqual([expect.objectContaining({ type: 'CartCleared' })]);
    });

    it('does nothing when clearing an empty cart', () => {
      const cart = anEmptyCart();
      cart.pullDomainEvents();

      cart.clear(LATER);

      expect(cart.pullDomainEvents()).toEqual([]);
    });
  });

  describe('checkout', () => {
    it('marks the cart as checked out and records the total', () => {
      const cart = aCartWith({ product: aProduct({ id: 1, priceInCents: 2_500 }), units: 2 });

      cart.checkout(LATER);

      expect(cart.status).toBe('CHECKED_OUT');
      expect(cart.checkedOutAt).toBe(LATER);
      expect(cart.pullDomainEvents()).toEqual([
        {
          type: 'CartCheckedOut',
          cartId: cart.id.value,
          customerId: 7,
          occurredAt: LATER,
          totalInCents: 5_000,
          currency: 'USD',
          totalQuantity: 2,
        },
      ]);
    });

    it('refuses to check out an empty cart', () => {
      expect(() => {
        anEmptyCart().checkout(LATER);
      }).toThrow(EmptyCartCheckoutError);
    });

    it('cannot be modified after checkout', () => {
      const cart = aCartWith({ product: aProduct({ id: 1 }) });
      cart.checkout(LATER);

      expect(() => {
        cart.addItem(aProduct({ id: 2 }), quantity(1), LATER);
      }).toThrow(CartNotActiveError);
      expect(() => {
        cart.removeItem(ProductId.create(1), LATER);
      }).toThrow(CartNotActiveError);
      expect(() => {
        cart.clear(LATER);
      }).toThrow(CartNotActiveError);
      expect(() => {
        cart.checkout(LATER);
      }).toThrow(CartNotActiveError);
    });
  });
});
