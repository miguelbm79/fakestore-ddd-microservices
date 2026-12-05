import { Router } from 'express';

import type { ServiceUrls } from '../../config/env.js';

const SERVICE_UNAVAILABLE = 503;

type Status = 'up' | 'down';

async function probe(url: string, timeoutMs: number): Promise<Status> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return response.ok ? 'up' : 'down';
  } catch {
    return 'down';
  }
}

export interface HealthRouterOptions {
  readonly serviceName: string;
  readonly services: ServiceUrls;
  readonly timeoutMs: number;
}

/**
 * - /live and /ready: the gateway itself (used by the orchestrator).
 * - /services: readiness of every downstream service, checked in parallel (for operators
 *   and the web app's status indicator).
 */
export function createHealthRouter({
  serviceName,
  services,
  timeoutMs,
}: HealthRouterOptions): Router {
  const router = Router();

  router.get(['/live', '/ready'], (_req, res) => {
    res.json({ status: 'up', service: serviceName });
  });

  router.get('/services', async (_req, res) => {
    const results = await Promise.all(
      Object.entries(services).map(
        async ([name, baseUrl]) =>
          [name, await probe(`${baseUrl}/health/ready`, timeoutMs)] as const,
      ),
    );
    const allUp = results.every(([, status]) => status === 'up');
    res
      .status(allUp ? 200 : SERVICE_UNAVAILABLE)
      .set('Cache-Control', 'no-store')
      .json({ status: allUp ? 'up' : 'degraded', services: Object.fromEntries(results) });
  });

  return router;
}
