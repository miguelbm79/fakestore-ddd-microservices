import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createDocsRouter, loadOpenApiDocument } from '../../src/http/routes/docs.routes.js';
import { SERVICE_ROUTES } from '../../src/http/routes/service-routes.js';

interface Operation {
  readonly security?: readonly Record<string, unknown>[];
}

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);

const document = loadOpenApiDocument() as {
  readonly openapi: string;
  readonly paths: Record<string, Record<string, Operation>>;
};

const apiPaths = Object.keys(document.paths).filter((path) => path.startsWith('/api/'));

function routeFor(path: string): (typeof SERVICE_ROUTES)[number] | undefined {
  return SERVICE_ROUTES.find((route) =>
    route.paths.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)),
  );
}

function operationsOf(path: string): [string, Operation][] {
  return Object.entries(document.paths[path] ?? {}).filter(([method]) => HTTP_METHODS.has(method));
}

describe('OpenAPI contract', () => {
  it('is an OpenAPI 3.1 document', () => {
    expect(document.openapi).toBe('3.1.0');
  });

  it('only documents /api paths that the gateway actually routes', () => {
    const unroutable = apiPaths.filter((path) => !routeFor(path));

    expect(unroutable).toEqual([]);
  });

  it('documents every route prefix the gateway exposes', () => {
    const undocumented = SERVICE_ROUTES.flatMap((route) => route.paths).filter(
      (prefix) => !apiPaths.some((path) => path === prefix || path.startsWith(`${prefix}/`)),
    );

    expect(undocumented).toEqual([]);
  });

  it('marks exactly the gateway-protected operations as requiring a bearer token', () => {
    const mismatches = apiPaths.flatMap((path) =>
      operationsOf(path)
        .filter(([, operation]) => {
          // Operations inherit the global bearer requirement unless they set `security: []`.
          const isPublic = operation.security?.length === 0;
          return isPublic === routeFor(path)?.requiresAuthentication;
        })
        .map(([method]) => `${method.toUpperCase()} ${path}`),
    );

    expect(mismatches).toEqual([]);
  });
});

describe('docs endpoints', () => {
  const app = express().use(createDocsRouter(loadOpenApiDocument()));

  it('serves the contract as JSON', async () => {
    const response = await request(app).get('/openapi.json');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ openapi: '3.1.0', info: { version: '0.1.0' } });
  });

  it('serves Swagger UI with a strict CSP that does not force HTTPS', async () => {
    const response = await request(app).get('/docs/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('Fake Store API docs');
    const csp = String(response.headers['content-security-policy']);
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });
});
