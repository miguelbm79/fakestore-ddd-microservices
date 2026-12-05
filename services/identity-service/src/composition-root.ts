import type { Logger } from 'pino';

import { GetUserProfileUseCase } from './application/get-user-profile.use-case.js';
import { LoginUseCase } from './application/login.use-case.js';
import type { AppConfig } from './infrastructure/config/env.js';
import { FakeStoreClient } from './infrastructure/fake-store/fake-store-client.js';
import { FakeStoreCredentialsVerifier } from './infrastructure/fake-store/fake-store-credentials-verifier.js';
import { FakeStoreUserDirectory } from './infrastructure/fake-store/fake-store-user-directory.js';
import { CircuitBreaker } from './infrastructure/resilience/circuit-breaker.js';
import { JwtTokenIssuer } from './infrastructure/security/jwt-token-issuer.js';
import type { SigningKey } from './infrastructure/security/signing-key.js';
import type { IdentityRouterDependencies } from './interfaces/http/routes/identity.routes.js';

export interface CompositionOptions {
  readonly config: AppConfig;
  readonly logger: Logger;
  readonly signingKey: SigningKey;
}

function createFakeStoreClient({ config, logger }: CompositionOptions): FakeStoreClient {
  return new FakeStoreClient({
    baseUrl: config.fakeStore.baseUrl,
    timeoutMs: config.fakeStore.timeoutMs,
    maxRetries: config.fakeStore.maxRetries,
    retryBaseDelayMs: config.fakeStore.retryBaseDelayMs,
    logger,
    circuitBreaker: new CircuitBreaker({
      ...config.fakeStore.circuitBreaker,
      onStateChange: (from, to) => {
        logger.warn({ from, to }, 'Fake Store circuit breaker changed state');
      },
    }),
  });
}

/** Wires Fake Store adapters and the JWT issuer into the use cases. */
export function createIdentityModule(options: CompositionOptions): IdentityRouterDependencies {
  const { config, logger, signingKey } = options;
  const client = createFakeStoreClient(options);
  const users = new FakeStoreUserDirectory(client, logger);

  return {
    login: new LoginUseCase({
      credentials: new FakeStoreCredentialsVerifier(client),
      users,
      tokens: new JwtTokenIssuer({
        signingKey,
        issuer: config.jwt.issuer,
        audience: config.jwt.audience,
        ttlSeconds: config.jwt.accessTokenTtlSeconds,
      }),
    }),
    getUserProfile: new GetUserProfileUseCase(users),
    publicJwk: signingKey.publicJwk,
  };
}
