import type { Server } from 'node:http';

import type { Logger } from 'pino';

const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10_000;
const SHUTDOWN_SIGNALS: readonly NodeJS.Signals[] = ['SIGTERM', 'SIGINT'];

export interface GracefulShutdownOptions {
  readonly timeoutMs?: number;
  /** Releases resources (e.g. the database pool) after the HTTP server stops. */
  readonly onShutdown?: () => Promise<void>;
}

/**
 * Stops accepting new connections, lets in-flight requests finish, releases resources,
 * then exits. Containers (Docker, ECS, Kubernetes) send SIGTERM before killing a process.
 */
export function registerGracefulShutdown(
  server: Server,
  logger: Logger,
  { timeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS, onShutdown }: GracefulShutdownOptions = {},
): void {
  let isShuttingDown = false;

  const closeResources = async (): Promise<void> => {
    try {
      await onShutdown?.();
      logger.info('Shutdown completed');
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, 'Error while releasing resources');
      process.exit(1);
    }
  };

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
      }
      void closeResources();
    });
    server.closeIdleConnections();
  };

  for (const signal of SHUTDOWN_SIGNALS) {
    process.once(signal, shutdown);
  }
}
