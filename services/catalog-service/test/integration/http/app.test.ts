import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../../src/interfaces/http/app.js';
import { PROBLEM_CONTENT_TYPE } from '../../../src/interfaces/http/problem-details.js';
import { createInMemoryCatalog } from '../../helpers/in-memory-catalog.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';

const SERVICE_NAME = 'catalog-service';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function buildApp(): ReturnType<typeof createApp> {
  return createApp({
    logger: createSilentLogger(),
    serviceName: SERVICE_NAME,
    catalog: createInMemoryCatalog(),
  });
}

describe('HTTP app', () => {
  describe('health endpoints', () => {
    it('GET /health/live reports the service as up', async () => {
      const response = await request(buildApp()).get('/health/live');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ status: 'up', service: SERVICE_NAME });
    });

    it('GET /health/ready reports the service as ready', async () => {
      const response = await request(buildApp()).get('/health/ready');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'up', service: SERVICE_NAME });
    });
  });

  describe('request id', () => {
    it('generates a request id when the client does not send one', async () => {
      const response = await request(buildApp()).get('/health/live');

      expect(response.headers['x-request-id']).toMatch(UUID_PATTERN);
    });

    it('propagates a valid incoming request id', async () => {
      const response = await request(buildApp())
        .get('/health/live')
        .set('x-request-id', 'trace-12345678');

      expect(response.headers['x-request-id']).toBe('trace-12345678');
    });

    it('replaces an unsafe incoming request id', async () => {
      const response = await request(buildApp())
        .get('/health/live')
        .set('x-request-id', 'bad id with spaces');

      expect(response.headers['x-request-id']).toMatch(UUID_PATTERN);
    });
  });

  describe('errors', () => {
    it('returns a 404 problem document for unknown routes', async () => {
      const response = await request(buildApp()).get('/does-not-exist');

      expect(response.status).toBe(404);
      expect(response.headers['content-type']).toContain(PROBLEM_CONTENT_TYPE);
      expect(response.body).toMatchObject({
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        code: 'NOT_FOUND',
        instance: '/does-not-exist',
      });
      expect(response.body.requestId).toBe(response.headers['x-request-id']);
    });

    it('returns a 400 problem document for malformed JSON', async () => {
      const response = await request(buildApp())
        .post('/health/live')
        .set('content-type', 'application/json')
        .send('{"broken": ');

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ status: 400, code: 'BAD_REQUEST' });
    });
  });

  describe('security headers', () => {
    it('hides the framework and sets defensive headers', async () => {
      const response = await request(buildApp()).get('/health/live');

      expect(response.headers['x-powered-by']).toBeUndefined();
      expect(response.headers['x-content-type-options']).toBe('nosniff');
    });
  });
});
