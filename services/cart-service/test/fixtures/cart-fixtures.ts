import type { ProductSnapshot } from '../../src/domain/cart/cart-item.js';
import { Cart } from '../../src/domain/cart/cart.js';
import { CustomerId, ProductId } from '../../src/domain/cart/identifiers.js';
import { Quantity } from '../../src/domain/cart/quantity.js';
import { Money } from '../../src/domain/shared/money.js';

export const NOW = new Date('2026-12-05T10:00:00.000Z');
export const LATER = new Date('2026-12-05T10:05:00.000Z');

export function aProduct(
  overrides: { id?: number; priceInCents?: number; currency?: string; title?: string } = {},
): ProductSnapshot {
  const {
    id = 1,
    priceInCents = 1_000,
    currency = 'USD',
    title = `Product ${String(id)}`,
  } = overrides;
  return {
    productId: ProductId.create(id),
    title,
    imageUrl: `https://fakestoreapi.com/img/${String(id)}.png`,
    unitPrice: Money.fromCents(priceInCents, currency),
  };
}

export function quantity(value: number): Quantity {
  return Quantity.create(value);
}

export function anEmptyCart(customerId = 7): Cart {
  return Cart.create({ customerId: CustomerId.create(customerId), currency: 'USD', now: NOW });
}

/** A cart that already holds the given products (1 unit each unless specified). */
export function aCartWith(...lines: { product: ProductSnapshot; units?: number }[]): Cart {
  const cart = anEmptyCart();
  for (const { product, units = 1 } of lines) {
    cart.addItem(product, Quantity.create(units), NOW);
  }
  cart.pullDomainEvents();
  return cart;
}
