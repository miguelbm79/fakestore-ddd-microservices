import type { Request } from 'express';
import { z } from 'zod';

import { UnauthorizedError } from '../../shared/errors/app-error.js';

/**
 * Identity propagated by the API gateway after it validates the JWT (Phase 4).
 * The gateway removes this header from external requests, so clients cannot forge it.
 */
export const CUSTOMER_ID_HEADER = 'x-customer-id';

const customerIdSchema = z.coerce.number().int().positive();

export function customerIdFrom(req: Request): number {
  const parsed = customerIdSchema.safeParse(req.header(CUSTOMER_ID_HEADER));
  if (!parsed.success) {
    throw new UnauthorizedError(`Missing or invalid ${CUSTOMER_ID_HEADER} header.`);
  }
  return parsed.data;
}
