import type { Cart, CartItem, LoginResult, Money, Product, UserProfile } from '@/api/types';

export function money(amountInCents: number, currency = 'USD'): Money {
  return { amount: amountInCents / 100, amountInCents, currency };
}

export function product(id: number, overrides: Partial<Product> = {}): Product {
  return {
    id,
    title: `Product ${String(id)}`,
    description: `Description of product ${String(id)}`,
    price: money(id * 1_000),
    category: 'electronics',
    image: `https://fakestoreapi.com/img/${String(id)}.png`,
    rating: { rate: 4, count: 10 * id },
    ...overrides,
  };
}

export const PRODUCTS: Product[] = [
  product(1, {
    title: 'Backpack',
    price: money(10_995),
    category: "men's clothing",
    rating: { rate: 3.9, count: 120 },
  }),
  product(5, {
    title: 'Bracelet',
    price: money(69_500),
    category: 'jewelery',
    rating: { rate: 4.6, count: 400 },
  }),
  product(9, {
    title: 'Hard drive',
    price: money(6_400),
    category: 'electronics',
    rating: { rate: 3.3, count: 203 },
  }),
];

export const CATEGORIES = ['electronics', 'jewelery', "men's clothing", "women's clothing"];

export const USER: UserProfile = {
  id: 2,
  username: 'mor_2314',
  email: 'morrison@gmail.com',
  firstName: 'david',
  lastName: 'morrison',
  displayName: 'David Morrison',
};

export function loginResult(expiresIn = 900): LoginResult {
  return { accessToken: 'header.payload.signature', tokenType: 'Bearer', expiresIn, user: USER };
}

export function cartItem(productId: number, quantity: number, unitPriceCents = 1_000): CartItem {
  return {
    productId,
    title: `Product ${String(productId)}`,
    image: `https://fakestoreapi.com/img/${String(productId)}.png`,
    unitPrice: money(unitPriceCents),
    quantity,
    subtotal: money(unitPriceCents * quantity),
  };
}

export function cart(items: CartItem[], overrides: Partial<Cart> = {}): Cart {
  const totalCents = items.reduce((sum, item) => sum + item.subtotal.amountInCents, 0);
  return {
    id: '7d0b6c1f-7f7a-4f0e-9b8e-3e1f2d4c5a6b',
    customerId: USER.id,
    status: 'ACTIVE',
    items,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    total: money(totalCents),
    createdAt: '2026-12-05T15:00:00.000Z',
    updatedAt: '2026-12-05T15:00:00.000Z',
    checkedOutAt: null,
    ...overrides,
  };
}

/** RFC 9457 body, as the gateway and the services send it. */
export function problem(
  status: number,
  code: string,
  detail = 'Something failed.',
): Record<string, unknown> {
  return {
    type: 'about:blank',
    title: 'Error',
    status,
    detail,
    instance: '/test',
    code,
    requestId: 'req-12345678',
  };
}
