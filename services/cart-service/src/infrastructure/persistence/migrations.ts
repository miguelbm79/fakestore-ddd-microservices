export interface Migration {
  /** Unique, ordered identifier. Never rename or edit a migration once it has been applied. */
  readonly id: string;
  readonly statements: readonly string[];
}

/**
 * Versioned schema changes, applied in order and recorded in `schema_migrations`.
 * Kept in TypeScript (not .sql files) so they ship inside the compiled build.
 */
export const MIGRATIONS: readonly Migration[] = [
  {
    id: '001_create_carts',
    statements: [
      `CREATE TABLE carts (
        id UUID PRIMARY KEY,
        customer_id INTEGER NOT NULL CHECK (customer_id > 0),
        status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'CHECKED_OUT')),
        currency CHAR(3) NOT NULL,
        version INTEGER NOT NULL CHECK (version > 0),
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL,
        checked_out_at TIMESTAMPTZ,
        CONSTRAINT carts_checked_out_has_date
          CHECK ((status = 'CHECKED_OUT') = (checked_out_at IS NOT NULL))
      )`,
      // Business rule enforced by the database too: one ACTIVE cart per customer.
      `CREATE UNIQUE INDEX carts_one_active_per_customer
        ON carts (customer_id) WHERE status = 'ACTIVE'`,
      `CREATE INDEX carts_order_history
        ON carts (customer_id, checked_out_at DESC) WHERE status = 'CHECKED_OUT'`,
      `CREATE TABLE cart_items (
        cart_id UUID NOT NULL REFERENCES carts (id) ON DELETE CASCADE,
        product_id INTEGER NOT NULL CHECK (product_id > 0),
        product_title TEXT NOT NULL,
        product_image TEXT NOT NULL,
        unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
        quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
        added_at TIMESTAMPTZ NOT NULL,
        PRIMARY KEY (cart_id, product_id)
      )`,
    ],
  },
];
