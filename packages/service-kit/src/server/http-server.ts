import { createServer, type RequestListener, type Server } from 'node:http';

import type { Logger } from 'pino';

import { registerGracefulShutdown, type GracefulShutdownOptions } from './graceful-shutdown.js';

export interface StartHttpServerOptions extends GracefulShutdownOptions {
  readonly port: number;
  readonly logger: Logger;
  /** Extra fields for the "listening" log line (environment, downstream URLs...). */
  readonly logContext?: Readonly<Record<string, unknown>>;
}

/** Crashes on programming errors instead of running in an unknown state (fail fast). */
export function registerProcessHandlers(logger: Logger): void {
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Unhandled promise rejection');
    process.exit(1);
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    process.exit(1);
  });
}

/**
 * Starts listening and wires graceful shutdown. If the port cannot be opened
 * (e.g. it is already in use) the process stops instead of running without a server.
 */
export function startHttpServer(app: RequestListener, options: StartHttpServerOptions): Server {
  const { port, logger, logContext = {}, ...shutdownOptions } = options;
  const server = createServer(app);

  server.once('error', (error) => {
    logger.fatal({ err: error, port }, 'Failed to start HTTP server');
    process.exit(1);
  });
  server.listen(port, () => {
    // Log the real port: with port 0 the operating system picks a free one.
    const address = server.address();
    const boundPort = typeof address === 'object' && address !== null ? address.port : port;
    logger.info({ port: boundPort, ...logContext }, 'HTTP server listening');
  });
  registerGracefulShutdown(server, logger, shutdownOptions);

  return server;
}
