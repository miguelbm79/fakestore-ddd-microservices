import { Router } from 'express';
import { z } from 'zod';

import type { GetUserProfileUseCase } from '../../../application/get-user-profile.use-case.js';
import type { LoginUseCase } from '../../../application/login.use-case.js';
import type { PublicJwk } from '../../../infrastructure/security/signing-key.js';
import { customerIdFrom } from '../customer-identity.js';
import { parseOrThrow } from '../validation.js';

const MAX_CREDENTIAL_LENGTH = 100;
const JWKS_CACHE_CONTROL = 'public, max-age=300';

const loginBodySchema = z.object({
  username: z.string().min(1).max(MAX_CREDENTIAL_LENGTH),
  password: z.string().min(1).max(MAX_CREDENTIAL_LENGTH),
});

export interface IdentityRouterDependencies {
  readonly login: LoginUseCase;
  readonly getUserProfile: GetUserProfileUseCase;
  readonly publicJwk: PublicJwk;
}

export function createIdentityRouter(deps: IdentityRouterDependencies): Router {
  const router = Router();

  router.post('/auth/login', async (req, res) => {
    const credentials = parseOrThrow(loginBodySchema, req.body, 'Invalid request body.');
    const result = await deps.login.execute(credentials);
    res.set('Cache-Control', 'no-store').json({ data: result });
  });

  /** Profile of the authenticated user; the gateway sets x-customer-id from the token. */
  router.get('/users/me', async (req, res) => {
    const userId = customerIdFrom(req);
    const profile = await deps.getUserProfile.execute({ userId });
    res.set('Cache-Control', 'no-store').json({ data: profile });
  });

  /** JSON Web Key Set: the public keys verifiers use to check token signatures. */
  router.get('/.well-known/jwks.json', (_req, res) => {
    res.set('Cache-Control', JWKS_CACHE_CONTROL).json({ keys: [deps.publicJwk] });
  });

  return router;
}
