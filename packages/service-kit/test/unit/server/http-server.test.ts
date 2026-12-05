import { createServer, type AddressInfo, type Server } from 'node:net';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerProcessHandlers, startHttpServer } from '../../../src/server/http-server.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';

const PROCESS_EVENTS = ['unhandledRejection', 'uncaughtException', 'SIGTERM', 'SIGINT'];
/** The process seen as a plain event emitter, to add and remove listeners generically. */
const processEvents: NodeJS.EventEmitter = process;

/** Removes only the listeners a test added, never the ones Vitest itself relies on. */
function snapshotListeners(): () => void {
  const before = new Map(PROCESS_EVENTS.map((event) => [event, processEvents.listeners(event)]));
  return () => {
    for (const event of PROCESS_EVENTS) {
      for (const listener of processEvents.listeners(event)) {
        if (!before.get(event)?.includes(listener)) {
          processEvents.removeListener(event, listener as (...args: unknown[]) => void);
        }
      }
    }
  };
}

function occupyPort(): Promise<Server> {
  const blocker = createServer();
  return new Promise((resolve) =>
    blocker.listen(0, () => {
      resolve(blocker);
    }),
  );
}

describe('server lifecycle', () => {
  let exitSpy: ReturnType<typeof vi.spyOn>;
  let restoreListeners: () => void;

  beforeEach(() => {
    exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    restoreListeners = snapshotListeners();
  });

  afterEach(() => {
    restoreListeners();
    vi.restoreAllMocks();
  });

  it('starts listening, logs the port and registers graceful shutdown', async () => {
    const logger = createSilentLogger();
    const infoSpy = vi.spyOn(logger, 'info');
    const sigtermListeners = process.listenerCount('SIGTERM');

    const server = startHttpServer((_req, res) => res.end('ok'), {
      port: 0,
      logger,
      logContext: { env: 'test' },
    });

    await vi.waitFor(() => {
      expect(infoSpy).toHaveBeenCalledWith(
        { port: (server.address() as AddressInfo).port, env: 'test' },
        'HTTP server listening',
      );
    });
    expect(server.listening).toBe(true);
    expect(process.listenerCount('SIGTERM')).toBe(sigtermListeners + 1);
    server.close();
  });

  it('stops the process when the port is already in use', async () => {
    const blocker = await occupyPort();
    const { port } = blocker.address() as AddressInfo;
    const logger = createSilentLogger();
    const fatalSpy = vi.spyOn(logger, 'fatal');

    startHttpServer((_req, res) => res.end(), { port, logger });

    await vi.waitFor(() => {
      expect(exitSpy).toHaveBeenCalledWith(1);
    });
    expect(fatalSpy).toHaveBeenCalledOnce();
    blocker.close();
  });

  it.each(['unhandledRejection', 'uncaughtException'])(
    'logs and exits on %s instead of running in an unknown state',
    (event) => {
      const logger = createSilentLogger();
      const fatalSpy = vi.spyOn(logger, 'fatal');
      registerProcessHandlers(logger);

      processEvents.emit(event, new Error('bug'));

      expect(fatalSpy).toHaveBeenCalledOnce();
      expect(exitSpy).toHaveBeenCalledWith(1);
    },
  );
});
