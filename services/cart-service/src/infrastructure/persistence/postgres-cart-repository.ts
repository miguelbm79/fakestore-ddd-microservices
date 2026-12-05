import type { CartRepository } from '../../domain/cart/cart-repository.js';
import type { Cart } from '../../domain/cart/cart.js';
import type { CustomerId } from '../../domain/cart/identifiers.js';
import { ConcurrentModificationError } from '../../shared/errors/app-error.js';
import { toCart, toItemParams, type CartItemRow, type CartRow } from './cart-row-mapper.js';
import { isUniqueViolation, type Database, type Queryable } from './database.js';

const CART_COLUMNS =
  'id, customer_id, status, currency, version, created_at, updated_at, checked_out_at';

const SELECT_ACTIVE_CART = `SELECT ${CART_COLUMNS} FROM carts
  WHERE customer_id = $1 AND status = 'ACTIVE'`;

const SELECT_ORDER_HISTORY = `SELECT ${CART_COLUMNS} FROM carts
  WHERE customer_id = $1 AND status = 'CHECKED_OUT'
  ORDER BY checked_out_at DESC`;

const SELECT_ITEMS = `SELECT cart_id, product_id, product_title, product_image,
    unit_price_cents, quantity, added_at
  FROM cart_items WHERE cart_id = ANY($1::uuid[])
  ORDER BY added_at, product_id`;

const INSERT_CART = `INSERT INTO carts (${CART_COLUMNS})
  VALUES ($1, $2, $3, $4, 1, $5, $6, $7)`;

/** Optimistic locking: the update only succeeds if nobody saved the cart since we read it. */
const UPDATE_CART = `UPDATE carts
  SET status = $3, version = version + 1, updated_at = $4, checked_out_at = $5
  WHERE id = $1 AND version = $2`;

const DELETE_ITEMS = 'DELETE FROM cart_items WHERE cart_id = $1';

const INSERT_ITEM = `INSERT INTO cart_items (cart_id, product_id, product_title, product_image,
    unit_price_cents, quantity, added_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7)`;

/**
 * Adapter: implements the CartRepository port with PostgreSQL.
 * The aggregate is always saved as a whole, inside one transaction.
 */
export class PostgresCartRepository implements CartRepository {
  constructor(private readonly database: Database) {}

  public async findActiveByCustomer(customerId: CustomerId): Promise<Cart | null> {
    const carts = await this.loadCarts(SELECT_ACTIVE_CART, [customerId.value]);
    return carts[0] ?? null;
  }

  public findCheckedOutByCustomer(customerId: CustomerId): Promise<readonly Cart[]> {
    return this.loadCarts(SELECT_ORDER_HISTORY, [customerId.value]);
  }

  public async save(cart: Cart): Promise<void> {
    try {
      await this.database.transaction(async (tx) => {
        await (cart.version === 0 ? this.insertCart(tx, cart) : this.updateCart(tx, cart));
        await this.replaceItems(tx, cart);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConcurrentModificationError(
          'The customer already has an active cart. Reload it and try again.',
        );
      }
      throw error;
    }
  }

  private async loadCarts(sql: string, params: readonly unknown[]): Promise<Cart[]> {
    const { rows } = await this.database.query<CartRow>(sql, params);
    if (rows.length === 0) {
      return [];
    }
    const { rows: itemRows } = await this.database.query<CartItemRow>(SELECT_ITEMS, [
      rows.map((row) => row.id),
    ]);
    return rows.map((row) =>
      toCart(
        row,
        itemRows.filter((item) => item.cart_id === row.id),
      ),
    );
  }

  private async insertCart(tx: Queryable, cart: Cart): Promise<void> {
    await tx.query(INSERT_CART, [
      cart.id.value,
      cart.customerId.value,
      cart.status,
      cart.currency,
      cart.createdAt,
      cart.updatedAt,
      cart.checkedOutAt,
    ]);
  }

  private async updateCart(tx: Queryable, cart: Cart): Promise<void> {
    const { rowCount } = await tx.query(UPDATE_CART, [
      cart.id.value,
      cart.version,
      cart.status,
      cart.updatedAt,
      cart.checkedOutAt,
    ]);
    if (rowCount === 0) {
      throw new ConcurrentModificationError(
        'The cart was changed by another request. Reload it and try again.',
      );
    }
  }

  /** Items have no life outside their cart, so the whole collection is rewritten. */
  private async replaceItems(tx: Queryable, cart: Cart): Promise<void> {
    await tx.query(DELETE_ITEMS, [cart.id.value]);
    for (const item of cart.lines) {
      await tx.query(INSERT_ITEM, toItemParams(cart, item));
    }
  }
}
