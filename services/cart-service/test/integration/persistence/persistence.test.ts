/**
 * Persistence tests, run against every available engine (PGlite always, real PostgreSQL
 * when TEST_DATABASE_URL is set). They live in one file so they run sequentially and
 * never reset the schema under each other's feet.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ConcurrentModificationError } from '../../../src/domain/cart/cart-repository.js';
import { Cart } from '../../../src/domain/cart/cart.js';
import { CustomerId, ProductId } from '../../../src/domain/cart/identifiers.js';
import type { Database } from '../../../src/infrastructure/persistence/database.js';
import { runMigrations } from '../../../src/infrastructure/persistence/migrator.js';
import { PostgresCartRepository } from '../../../src/infrastructure/persistence/postgres-cart-repository.js';
import { aProduct, LATER, NOW, quantity } from '../../fixtures/cart-fixtures.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';
import { resetSchema, testDatabaseFactories } from '../../helpers/test-databases.js';

const CUSTOMER = CustomerId.create(7);

describe.each(testDatabaseFactories())('PostgresCartRepository on $name', ({ create }) => {
  let database: Database;
  let repository: PostgresCartRepository;

  beforeAll(async () => {
    database = await create();
    await resetSchema(database);
    await runMigrations(database, createSilentLogger());
    repository = new PostgresCartRepository(database);
  });

  afterAll(async () => {
    await database.close();
  });

  beforeEach(async () => {
    await database.query('TRUNCATE carts CASCADE');
  });

  function newCartWithItems(customerId = CUSTOMER): Cart {
    const cart = Cart.create({ customerId, currency: 'USD', now: NOW });
    cart.addItem(aProduct({ id: 1, priceInCents: 10_995, title: 'Backpack' }), quantity(2), NOW);
    cart.addItem(aProduct({ id: 5, priceInCents: 69_500 }), quantity(1), LATER);
    return cart;
  }

  it('saves a new cart and loads it back with its items', async () => {
    const cart = newCartWithItems();

    await repository.save(cart);
    const loaded = await repository.findActiveByCustomer(CUSTOMER);

    expect(loaded?.id.equals(cart.id)).toBe(true);
    expect(loaded?.version).toBe(1);
    expect(loaded?.currency).toBe('USD');
    expect(loaded?.lines.map((item) => [item.productId.value, item.quantity.value])).toEqual([
      [1, 2],
      [5, 1],
    ]);
    expect(loaded?.lines[0]?.title).toBe('Backpack');
    expect(loaded?.total().amountInCents).toBe(10_995 * 2 + 69_500);
    expect(loaded?.createdAt.toISOString()).toBe(NOW.toISOString());
    expect(loaded?.pullDomainEvents()).toEqual([]);
  });

  it('returns null when the customer has no active cart', async () => {
    await expect(repository.findActiveByCustomer(CustomerId.create(999))).resolves.toBeNull();
  });

  it('updates an existing cart and increments its version', async () => {
    await repository.save(newCartWithItems());
    const loaded = await repository.findActiveByCustomer(CUSTOMER);
    if (!loaded) throw new Error('cart not found');

    loaded.removeItem(ProductId.create(5), LATER);
    loaded.changeItemQuantity(ProductId.create(1), quantity(4), LATER);
    await repository.save(loaded);
    const reloaded = await repository.findActiveByCustomer(CUSTOMER);

    expect(reloaded?.version).toBe(2);
    expect(reloaded?.totalQuantity()).toBe(4);
    expect(reloaded?.lines).toHaveLength(1);
  });

  it('rejects a stale update (optimistic locking)', async () => {
    await repository.save(newCartWithItems());
    const firstReader = await repository.findActiveByCustomer(CUSTOMER);
    const secondReader = await repository.findActiveByCustomer(CUSTOMER);
    if (!firstReader || !secondReader) throw new Error('cart not found');

    firstReader.clear(LATER);
    await repository.save(firstReader);
    secondReader.checkout(LATER);

    await expect(repository.save(secondReader)).rejects.toThrow(ConcurrentModificationError);
    const current = await repository.findActiveByCustomer(CUSTOMER);
    expect(current?.status).toBe('ACTIVE');
    expect(current?.isEmpty()).toBe(true);
  });

  it('refuses a second active cart for the same customer', async () => {
    await repository.save(newCartWithItems());

    await expect(repository.save(newCartWithItems())).rejects.toThrow(
      'The customer already has an active cart.',
    );
  });

  it('keeps checked-out carts as order history, most recent first', async () => {
    const first = newCartWithItems();
    first.checkout(LATER);
    await repository.save(first);
    const second = newCartWithItems();
    second.checkout(new Date('2026-12-06T09:00:00.000Z'));
    await repository.save(second);
    await repository.save(newCartWithItems());

    const history = await repository.findCheckedOutByCustomer(CUSTOMER);

    expect(history.map((cart) => cart.id.value)).toEqual([second.id.value, first.id.value]);
    expect(history[1]?.checkedOutAt?.toISOString()).toBe(LATER.toISOString());
    expect(history[0]?.lines).toHaveLength(2);
  });

  it('persists the status change of a checkout', async () => {
    await repository.save(newCartWithItems());
    const loaded = await repository.findActiveByCustomer(CUSTOMER);
    if (!loaded) throw new Error('cart not found');

    loaded.checkout(LATER);
    await repository.save(loaded);

    await expect(repository.findActiveByCustomer(CUSTOMER)).resolves.toBeNull();
    await expect(repository.findCheckedOutByCustomer(CUSTOMER)).resolves.toHaveLength(1);
  });
});

describe.each(testDatabaseFactories())('runMigrations on $name', ({ create }) => {
  let database: Database;

  beforeAll(async () => {
    database = await create();
    await resetSchema(database);
  });

  afterAll(async () => {
    await database.close();
  });

  it('applies pending migrations once and records them', async () => {
    const firstRun = await runMigrations(database, createSilentLogger());
    const secondRun = await runMigrations(database, createSilentLogger());
    const { rows } = await database.query<{ id: string }>('SELECT id FROM schema_migrations');

    expect(firstRun).toEqual(['001_create_carts']);
    expect(secondRun).toEqual([]);
    expect(rows.map((row) => row.id)).toEqual(['001_create_carts']);
  });

  it('rolls back every statement of a failing migration', async () => {
    const broken = [
      { id: '900_partial', statements: ['CREATE TABLE should_not_exist (id INT)', 'NOT SQL'] },
    ];

    await expect(runMigrations(database, createSilentLogger(), broken)).rejects.toThrow();
    const { rows } = await database.query<{ name: string | null }>(
      "SELECT to_regclass('should_not_exist')::text AS name",
    );
    expect(rows[0]?.name).toBeNull();
  });

  it('enforces the database constraints of the schema', async () => {
    await expect(
      database.query(
        `INSERT INTO carts VALUES (gen_random_uuid(), 1, 'ACTIVE', 'USD', 1, now(), now(), now())`,
      ),
    ).rejects.toThrow();
  });
});
