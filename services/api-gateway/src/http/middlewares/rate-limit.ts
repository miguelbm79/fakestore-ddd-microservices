import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';

import { buildProblem, sendProblem } from '@fakestore/service-kit/http';

const TOO_MANY_REQUESTS = 429;

export interface RateLimitOptions {
  readonly windowMs: number;
  readonly limit: number;
  readonly message: string;
  /** Count only failed requests (e.g. wrong passwords), never successful ones. */
  readonly onlyFailures?: boolean;
}

/**
 * Per-client-IP request limit. Answers 429 with Problem Details and the standard
 * RateLimit headers, so clients know how long to wait.
 */
export function createRateLimiter({
  windowMs,
  limit,
  message,
  onlyFailures = false,
}: RateLimitOptions): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: onlyFailures,
    handler: (req, res) => {
      sendProblem(
        res,
        buildProblem(req, { status: TOO_MANY_REQUESTS, code: 'RATE_LIMITED', detail: message }),
      );
    },
  });
}
