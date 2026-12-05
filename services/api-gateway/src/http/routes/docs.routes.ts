import { readFileSync } from 'node:fs';

import { Router } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

/**
 * The OpenAPI contract lives at the package root (services/api-gateway/openapi.yaml).
 * This path resolves to it from src/ (development) and from dist/ (Docker image) alike.
 */
export const OPENAPI_DOCUMENT_URL = new URL('../../../openapi.yaml', import.meta.url);

export type OpenApiDocument = Record<string, unknown>;

/** Reads the contract once, at startup: a broken file stops the gateway (fail fast). */
export function loadOpenApiDocument(url: URL = OPENAPI_DOCUMENT_URL): OpenApiDocument {
  return parse(readFileSync(url, 'utf8')) as OpenApiDocument;
}

/**
 * - GET /openapi.json: the contract, for tools and code generators.
 * - GET /docs: Swagger UI to read the API and try it out from the browser.
 */
export function createDocsRouter(document: OpenApiDocument): Router {
  const router = Router();

  router.get('/openapi.json', (_req, res) => {
    res.json(document);
  });
  router.use(
    '/docs',
    // Same strict Content-Security-Policy as the rest of the gateway, except that plain
    // HTTP assets are not upgraded to HTTPS: the demo may be served without TLS.
    helmet.contentSecurityPolicy({ directives: { upgradeInsecureRequests: null } }),
    swaggerUi.serve,
    swaggerUi.setup(document, {
      customSiteTitle: 'Fake Store API docs',
      swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
    }),
  );

  return router;
}
