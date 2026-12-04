import { createServer, type Server } from 'node:http';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerGracefulShutdown } from '../../../../src/infrastructure/server/graceful-shutdown.js';
import { createSilentLogger } from '../../../helpers/silent-logger.js';

function listen(server: Server): Promise<void> {
  return new Promise((resolve) => server.listen(0, resolve));
}

describe('registerGracefulShutdown', () => {
  let exitSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
  });

  afterEach(() => {
    process.removeAllListeners('SIGTERM');
    process.removeAllListeners('SIGINT');
    vi.restoreAllMocks();
  });

  it('closes the server and exits with code 0 on SIGTERM', async () => {
    const server = createServer();
    await listen(server);
    registerGracefulShutdown(server, createSilentLogger());

    process.emit('SIGTERM');

    await vi.waitFor(() => {
      expect(exitSpy).toHaveBeenCalledWith(0);
    });
    expect(server.listening).toBe(false);
  });

  it('ignores repeated signals while already shutting down', async () => {
    const server = createServer();
    await listen(server);
    const logger = createSilentLogger();
    const infoSpy = vi.spyOn(logger, 'info');
    registerGracefulShutdown(server, logger);

    process.emit('SIGTERM');
    process.emit('SIGINT');

    await vi.waitFor(() => {
      expect(exitSpy).toHaveBeenCalledWith(0);
    });
    const shutdownLogs = infoSpy.mock.calls.filter(
      ([, message]) => message === 'Shutdown signal received, closing HTTP server',
    );
    expect(shutdownLogs).toHaveLength(1);
  });
});
