import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { customerIdFrom } from '../../../src/http/customer-identity.js';
import { createErrorHandler } from '../../../src/http/error-handler.js';
import { createHealthRouter } from '../../../src/http/health.js';
import { notFoundHandler } from '../../../src/http/not-found.js';
import { PROBLEM_CONTENT_TYPE } from '../../../src/http/problem-details.js';
import { currentRequestId, requestContextMiddleware } from '../../../src/http/request-context.js';
import { createRequestLogger, resolveRequestId } from '../../../src/http/request-logger.js';
import { parseOrThrow } from '../../../src/http/validation.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A small app wired the same way the services wire theirs. */
function edgeApp(checkReadiness?: () => Promise<void>): Express {
  const logger = createSilentLogger();
  const app = express();
  app.use(createRequestLogger(logger));
  app.use(requestContextMiddleware);
  app.use(express.json());
  app.use('/health', createHealthRouter({ serviceName: 'test-service', checkReadiness }));

  app.get('/context', (_req, res) => {
    res.json({ requestId: currentRequestId() });
  });
  app.get('/me', (req, res) => {
    res.json({ customerId: customerIdFrom(req) });
  });
  app.post('/items', (req, res) => {
    const body = parseOrThrow(
      z.object({ quantity: z.number().int().positive() }),
      req.body,
      'Invalid item.',
    );
    res.status(201).json(body);
  });

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}

describe('request id (x-request-id)', () => {
  it('generates an id when the caller sends none', async () => {
    const response = await request(edgeApp()).get('/context');

    expect(response.headers['x-request-id']).toMatch(UUID_PATTERN);
    expect(response.body).toEqual({ requestId: response.headers['x-request-id'] });
  });

  it('reuses a safe id received from the caller, so the request can be traced', async () => {
    const response = await request(edgeApp()).get('/context').set('x-request-id', 'trace-1234');

    expect(response.headers['x-request-id']).toBe('trace-1234');
    expect(response.body).toEqual({ requestId: 'trace-1234' });
  });

  it.each(['short', 'has spaces in it', 'x'.repeat(65), 'line\nbreak-1234'])(
    'replaces an unsafe id (%j) to prevent log injection',
    (incoming) => {
      expect(resolveRequestId(incoming)).toMatch(UUID_PATTERN);
    },
  );

  it('replaces repeated headers', () => {
    expect(resolveRequestId(['trace-1234', 'trace-5678'])).toMatch(UUID_PATTERN);
  });

  it('has no request id outside of a request', () => {
    expect(currentRequestId()).toBeUndefined();
  });
});

describe('health endpoints', () => {
  it('reports liveness with the service name and uptime', async () => {
    const response = await request(edgeApp()).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'up', service: 'test-service' });
    expect(response.body).toHaveProperty('uptimeSeconds');
  });

  it('is ready when there are no dependencies to check', async () => {
    const response = await request(edgeApp()).get('/health/ready');

    expect(response.status).toBe(200);
  });

  it('is not ready (503) when its own dependency is down', async () => {
    const app = edgeApp(() => Promise.reject(new Error('database is down')));

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'down', service: 'test-service' });
  });
});

describe('customer identity (x-customer-id)', () => {
  it('reads the id propagated by the gateway', async () => {
    const response = await request(edgeApp()).get('/me').set('x-customer-id', '7');

    expect(response.body).toEqual({ customerId: 7 });
  });

  it.each([undefined, 'abc', '0', '-3', '1.5'])('answers 401 for %j', async (header) => {
    const call = request(edgeApp()).get('/me');
    const response = await (header === undefined ? call : call.set('x-customer-id', header));

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'UNAUTHORIZED' });
  });
});

describe('input validation and unknown routes', () => {
  it('passes valid input through', async () => {
    const response = await request(edgeApp()).post('/items').send({ quantity: 2 });

    expect(response.status).toBe(201);
  });

  it('answers 400 with one issue per invalid field', async () => {
    const response = await request(edgeApp()).post('/items').send({ quantity: -1 });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      detail: 'Invalid item.',
      errors: [{ field: 'quantity' }],
    });
  });

  it('names the whole request when the body itself is wrong', async () => {
    const response = await request(edgeApp())
      .post('/items')
      .set('content-type', 'application/json')
      .send('[]');

    expect(response.body).toMatchObject({ errors: [{ field: 'request' }] });
  });

  it('answers malformed JSON with 400 BAD_REQUEST instead of 500', async () => {
    const response = await request(edgeApp())
      .post('/items')
      .set('content-type', 'application/json')
      .send('{"quantity":');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('answers unknown routes with a 404 problem document', async () => {
    const response = await request(edgeApp()).get('/nope').set('x-request-id', 'trace-1234');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain(PROBLEM_CONTENT_TYPE);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      detail: 'Route GET /nope does not exist.',
      instance: '/nope',
      code: 'NOT_FOUND',
      requestId: 'trace-1234',
    });
  });
});
