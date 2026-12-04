import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createErrorHandler } from '../../../src/interfaces/http/middlewares/error-handler.js';
import { NotFoundError, ValidationError } from '../../../src/shared/errors/app-error.js';
import { createSilentLogger } from '../../helpers/silent-logger.js';

function appThrowing(error: unknown, logger = createSilentLogger()): Express {
  const app = express();
  app.get('/boom', () => {
    throw error;
  });
  app.use(createErrorHandler(logger));
  return app;
}

describe('error handler', () => {
  it('maps NotFoundError to 404', async () => {
    const response = await request(appThrowing(new NotFoundError('Product 99 not found.'))).get(
      '/boom',
    );

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND', detail: 'Product 99 not found.' });
  });

  it('maps ValidationError to 400 and includes the issues', async () => {
    const issues = [{ field: 'quantity', message: 'Must be greater than zero' }];
    const response = await request(
      appThrowing(new ValidationError('Invalid request.', issues)),
    ).get('/boom');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR', errors: issues });
  });

  it('omits the errors field when a validation error has no issues', async () => {
    const response = await request(appThrowing(new ValidationError('Invalid request.'))).get(
      '/boom',
    );

    expect(response.body).not.toHaveProperty('errors');
  });

  it('hides unexpected errors behind a generic 500 and logs them', async () => {
    const logger = createSilentLogger();
    const logSpy = vi.spyOn(logger, 'error');

    const response = await request(appThrowing(new Error('db password leaked'), logger)).get(
      '/boom',
    );

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      code: 'INTERNAL_ERROR',
      detail: 'An unexpected error occurred.',
    });
    expect(JSON.stringify(response.body)).not.toContain('db password leaked');
    expect(logSpy).toHaveBeenCalledOnce();
  });

  it('treats thrown non-error values as unexpected errors', async () => {
    const response = await request(appThrowing('a plain string')).get('/boom');

    expect(response.status).toBe(500);
  });
});
