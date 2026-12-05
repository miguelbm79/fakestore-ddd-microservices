import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

import express from 'express';

export interface ReceivedRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: Record<string, string | string[] | undefined>;
  readonly body: unknown;
}

export interface FakeService {
  readonly url: string;
  readonly received: ReceivedRequest[];
  close(): Promise<void>;
}

/**
 * A real HTTP server standing in for a downstream service. It records what the gateway
 * forwarded and echoes it back. Special paths simulate failures:
 * - POST /auth/login answers 401 unless the password is "right";
 * - any path ending in /slow never answers.
 */
export async function startFakeService(name: string): Promise<FakeService> {
  const received: ReceivedRequest[] = [];
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health/ready', (_req, res) => {
    res.json({ status: 'up', service: name });
  });
  app.post('/auth/login', (req, res) => {
    received.push({
      method: req.method,
      path: req.originalUrl,
      headers: req.headers,
      body: req.body,
    });
    const { password } = req.body as { password?: string };
    if (password === 'right') {
      res.json({ data: { accessToken: 'token' } });
      return;
    }
    res.status(401).json({ code: 'UNAUTHORIZED' });
  });
  app.get(/\/slow$/, () => undefined);
  app.use((req, res) => {
    received.push({
      method: req.method,
      path: req.originalUrl,
      headers: req.headers,
      body: req.body,
    });
    res.set('x-served-by', name).json({ service: name, path: req.originalUrl });
  });

  const server: Server = await new Promise((resolve) => {
    const started = app.listen(0, () => {
      resolve(started);
    });
  });
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${String(port)}`,
    received,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}

/** A URL where nothing is listening, to simulate a service that is down. */
export const DEAD_SERVICE_URL = 'http://127.0.0.1:1';
