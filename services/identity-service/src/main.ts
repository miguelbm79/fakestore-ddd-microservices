import { createLogger } from '@fakestore/service-kit/logging';
import { registerProcessHandlers, startHttpServer } from '@fakestore/service-kit/server';

import { createIdentityModule } from './composition-root.js';
import { loadConfig } from './infrastructure/config/env.js';
import { loadSigningKey } from './infrastructure/security/signing-key.js';
import { createApp } from './interfaces/http/app.js';

/** Composition root: config -> logger -> signing key -> use cases -> HTTP server. */
async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger({
    serviceName: config.serviceName,
    level: config.logLevel,
    pretty: config.nodeEnv === 'development',
  });
  registerProcessHandlers(logger);

  const signingKey = await loadSigningKey(config.jwt.privateKeyPem, logger);
  const app = createApp({
    logger,
    serviceName: config.serviceName,
    identity: createIdentityModule({ config, logger, signingKey }),
  });
  startHttpServer(app, { port: config.port, logger, logContext: { env: config.nodeEnv } });
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(`identity-service failed to start: ${String(error)}\n`);
  process.exit(1);
});
