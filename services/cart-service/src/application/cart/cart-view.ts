import type { CartItem } from '../../domain/cart/cart-item.js';
import type { Cart, CartStatus } from '../../domain/cart/cart.js';
import type { Money } from '../../domain/shared/money.js';

export interface MoneyView {
  readonly amount: number;
  readonly amountInCents: number;
  readonly currency: string;
}

export interface CartItemView {
  readonly productId: number;
  readonly title: string;
  readonly image: string;
  readonly unitPrice: MoneyView;
  readonly quantity: number;
  readonly subtotal: MoneyView;
}

/** Read model returned to clients; decoupled from the aggregate's internal structure. */
export interface CartView {
  readonly id: string;
  readonly customerId: number;
  readonly status: CartStatus;
  readonly items: readonly CartItemView[];
  readonly totalQuantity: number;
  readonly total: MoneyView;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly checkedOutAt: string | null;
}

function toMoneyView(money: Money): MoneyView {
  return {
    amount: money.toDecimal(),
    amountInCents: money.amountInCents,
    currency: money.currency,
  };
}

function toItemView(item: CartItem): CartItemView {
  return {
    productId: item.productId.value,
    title: item.title,
    image: item.imageUrl,
    unitPrice: toMoneyView(item.unitPrice),
    quantity: item.quantity.value,
    subtotal: toMoneyView(item.subtotal()),
  };
}

export function toCartView(cart: Cart): CartView {
  return {
    id: cart.id.value,
    customerId: cart.customerId.value,
    status: cart.status,
    items: cart.lines.map(toItemView),
    totalQuantity: cart.totalQuantity(),
    total: toMoneyView(cart.total()),
    createdAt: cart.createdAt.toISOString(),
    updatedAt: cart.updatedAt.toISOString(),
    checkedOutAt: cart.checkedOutAt?.toISOString() ?? null,
  };
}
