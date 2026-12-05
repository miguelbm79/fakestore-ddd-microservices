import { Router, type Response } from 'express';
import { z } from 'zod';

import { parseOrThrow } from '@fakestore/service-kit/http';

import type { CatalogUseCases } from '../../../application/catalog/catalog-use-cases.js';
import { SORT_ORDERS } from '../../../domain/product/product-repository.js';

const MAX_LIMIT = 100;
const MAX_CATEGORY_LENGTH = 50;
/** Catalog data changes rarely; let browsers and proxies reuse responses for a minute. */
const CACHE_CONTROL = 'public, max-age=60';

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).optional(),
  sort: z.enum(SORT_ORDERS).optional(),
});
const productParamsSchema = z.object({ id: z.coerce.number().int().positive() });
const categoryParamsSchema = z.object({
  category: z.string().trim().min(1).max(MAX_CATEGORY_LENGTH),
});

function sendData(res: Response, data: unknown): void {
  res.set('Cache-Control', CACHE_CONTROL).json({ data });
}

function sendList(res: Response, items: readonly unknown[]): void {
  res.set('Cache-Control', CACHE_CONTROL).json({ data: items, meta: { count: items.length } });
}

/**
 * Inbound adapter: translates HTTP into use case calls and back.
 * No business logic lives here. Express 5 forwards rejected promises to the error handler.
 */
export function createCatalogRouter(useCases: CatalogUseCases): Router {
  const router = Router();

  router.get('/products', async (req, res) => {
    const query = parseOrThrow(listQuerySchema, req.query, 'Invalid query parameters.');
    sendList(res, await useCases.listProducts.execute(query));
  });

  router.get('/products/:id', async (req, res) => {
    const { id } = parseOrThrow(productParamsSchema, req.params, 'Invalid product id.');
    sendData(res, await useCases.getProduct.execute({ id }));
  });

  router.get('/categories', async (_req, res) => {
    sendList(res, await useCases.listCategories.execute());
  });

  router.get('/categories/:category/products', async (req, res) => {
    const { category } = parseOrThrow(categoryParamsSchema, req.params, 'Invalid category.');
    const query = parseOrThrow(listQuerySchema, req.query, 'Invalid query parameters.');
    sendList(res, await useCases.listProductsByCategory.execute({ category, ...query }));
  });

  return router;
}
