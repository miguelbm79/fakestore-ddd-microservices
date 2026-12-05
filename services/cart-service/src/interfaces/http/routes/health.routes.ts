import { Router } from 'express';

const SERVICE_UNAVAILABLE = 503;

export interface HealthRouterOptions {
  readonly serviceName: string;
  /** Resolves when the service's own dependencies (its database) are reachable. */
  readonly checkReadiness: () => Promise<void>;
}

/**
 * - Liveness: the process is running (restart it if this fails).
 * - Readiness: the service can take traffic. It checks the service's OWN database,
 *   not other services: a catalog outage must not take the cart service out of rotation.
 */
export function createHealthRouter({ serviceName, checkReadiness }: HealthRouterOptions): Router {
  const router = Router();

  router.get('/live', (_req, res) => {
    res.json({ status: 'up', service: serviceName, uptimeSeconds: Math.round(process.uptime()) });
  });

  router.get('/ready', async (_req, res) => {
    try {
      await checkReadiness();
      res.json({ status: 'up', service: serviceName });
    } catch {
      res.status(SERVICE_UNAVAILABLE).json({ status: 'down', service: serviceName });
    }
  });

  return router;
}
