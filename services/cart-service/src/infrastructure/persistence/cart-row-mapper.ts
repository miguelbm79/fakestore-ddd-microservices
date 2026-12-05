import { CartItem } from '../../domain/cart/cart-item.js';
import { Cart, type CartStatus } from '../../domain/cart/cart.js';
import { CartId, CustomerId, ProductId } from '../../domain/cart/identifiers.js';
import { Quantity } from '../../domain/cart/quantity.js';
import { Money } from '../../domain/shared/money.js';

export interface CartRow {
  [column: string]: unknown;
  id: string;
  customer_id: number;
  status: string;
  currency: string;
  version: number;
  created_at: Date;
  updated_at: Date;
  checked_out_at: Date | null;
}

export interface CartItemRow {
  [column: string]: unknown;
  cart_id: string;
  product_id: number;
  product_title: string;
  product_image: string;
  unit_price_cents: number;
  quantity: number;
  added_at: Date;
}

const CART_STATUSES: readonly CartStatus[] = ['ACTIVE', 'CHECKED_OUT'];

function toStatus(value: string): CartStatus {
  const status = CART_STATUSES.find((candidate) => candidate === value);
  if (!status) {
    throw new Error(`Unknown cart status "${value}" in the database.`);
  }
  return status;
}

function toCartItem(row: CartItemRow, currency: string): CartItem {
  return CartItem.create({
    product: {
      productId: ProductId.create(row.product_id),
      title: row.product_title,
      imageUrl: row.product_image,
      unitPrice: Money.fromCents(row.unit_price_cents, currency),
    },
    quantity: Quantity.create(row.quantity),
    addedAt: row.added_at,
  });
}

/** Data mapper: rebuilds the aggregate from rows. The domain never sees SQL rows. */
export function toCart(row: CartRow, itemRows: readonly CartItemRow[]): Cart {
  const currency = row.currency.trim();
  return Cart.rehydrate({
    id: CartId.create(row.id),
    customerId: CustomerId.create(row.customer_id),
    status: toStatus(row.status),
    currency,
    items: itemRows.map((itemRow) => toCartItem(itemRow, currency)),
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    checkedOutAt: row.checked_out_at,
  });
}

export function toItemParams(cart: Cart, item: CartItem): unknown[] {
  return [
    cart.id.value,
    item.productId.value,
    item.title,
    item.imageUrl,
    item.unitPrice.amountInCents,
    item.quantity.value,
    item.addedAt,
  ];
}
