import type { Server } from 'node:http';

import type { Logger } from 'pino';

const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10_000;
const SHUTDOWN_SIGNALS: readonly NodeJS.Signals[] = ['SIGTERM', 'SIGINT'];

/**
 * Stops accepting new connections and lets in-flight requests finish before exiting.
 * Containers (Docker, ECS, Kubernetes) send SIGTERM before killing a process.
 */
export function registerGracefulShutdown(
  server: Server,
  logger: Logger,
  timeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
): void {
  let isShuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    logger.info({ signal }, 'Shutdown signal received, closing HTTP server');

    const forceExitTimer = setTimeout(() => {
      logger.error({ timeoutMs }, 'Graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, timeoutMs);
    forceExitTimer.unref();

    server.close((error) => {
      if (error) {
        logger.error({ err: error }, 'Error while closing HTTP server');
        process.exit(1);
        return;
      }
      logger.info('HTTP server closed');
      process.exit(0);
    });
    server.closeIdleConnections();
  };

  for (const signal of SHUTDOWN_SIGNALS) {
    process.once(signal, shutdown);
  }
}
