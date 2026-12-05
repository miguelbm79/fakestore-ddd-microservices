import { Router } from 'express';

export interface HealthRouterOptions {
  readonly serviceName: string;
}

/**
 * - Liveness: the process is running (restart it if this fails).
 * - Readiness: the service can take traffic (stop routing to it if this fails).
 *   Dependency checks (e.g. Fake Store API) will be added here in later phases.
 */
export function createHealthRouter({ serviceName }: HealthRouterOptions): Router {
  const router = Router();

  router.get('/live', (_req, res) => {
    res.json({ status: 'up', service: serviceName, uptimeSeconds: Math.round(process.uptime()) });
  });

  router.get('/ready', (_req, res) => {
    res.json({ status: 'up', service: serviceName });
  });

  return router;
}
