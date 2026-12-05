import { Router, type Response } from 'express';
import { z } from 'zod';

import type { CartUseCases } from '../../../application/cart/cart-use-cases.js';
import type { CartView } from '../../../application/cart/cart-view.js';
import { customerIdFrom } from '../customer-identity.js';
import { parseOrThrow } from '../validation.js';

/**
 * The HTTP layer only checks the SHAPE of the input (types). Business limits such as
 * "1 to 10 units" belong to the domain, which answers 422 when they are broken.
 */
const addItemBodySchema = z.object({
  productId: z.number().int(),
  quantity: z.number().int().default(1),
});
const quantityBodySchema = z.object({ quantity: z.number().int() });
const productParamsSchema = z.object({ productId: z.coerce.number().int() });

/** Carts are private, per-customer data: never cache them in browsers or proxies. */
function noStore(res: Response): Response {
  return res.set('Cache-Control', 'no-store');
}

function sendCart(res: Response, cart: CartView): void {
  noStore(res).json({ data: cart });
}

/** Inbound adapter: translates HTTP into use case calls. No business logic here. */
export function createCartRouter(useCases: CartUseCases): Router {
  const router = Router();

  router.get('/cart', async (req, res) => {
    const customerId = customerIdFrom(req);
    sendCart(res, await useCases.getActiveCart.execute({ customerId }));
  });

  router.post('/cart/items', async (req, res) => {
    const customerId = customerIdFrom(req);
    const body = parseOrThrow(addItemBodySchema, req.body, 'Invalid request body.');
    sendCart(res, await useCases.addItem.execute({ customerId, ...body }));
  });

  router.patch('/cart/items/:productId', async (req, res) => {
    const customerId = customerIdFrom(req);
    const { productId } = parseOrThrow(productParamsSchema, req.params, 'Invalid product id.');
    const { quantity } = parseOrThrow(quantityBodySchema, req.body, 'Invalid request body.');
    sendCart(res, await useCases.changeItemQuantity.execute({ customerId, productId, quantity }));
  });

  router.delete('/cart/items/:productId', async (req, res) => {
    const customerId = customerIdFrom(req);
    const { productId } = parseOrThrow(productParamsSchema, req.params, 'Invalid product id.');
    sendCart(res, await useCases.removeItem.execute({ customerId, productId }));
  });

  router.delete('/cart/items', async (req, res) => {
    const customerId = customerIdFrom(req);
    sendCart(res, await useCases.clearCart.execute({ customerId }));
  });

  router.post('/cart/checkout', async (req, res) => {
    const customerId = customerIdFrom(req);
    sendCart(res, await useCases.checkout.execute({ customerId }));
  });

  router.get('/cart/orders', async (req, res) => {
    const customerId = customerIdFrom(req);
    const orders = await useCases.listOrderHistory.execute({ customerId });
    noStore(res).json({ data: orders, meta: { count: orders.length } });
  });

  return router;
}
