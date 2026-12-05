import { describe, expect, it } from 'vitest';

import {
  InvalidTokenError,
  JwksTokenVerifier,
  KeySetUnavailableError,
} from '../../src/security/token-verifier.js';
import { DEAD_SERVICE_URL } from '../helpers/fake-service.js';
import { AUDIENCE, createTestKeys, ISSUER, signToken, verifierFor } from '../helpers/tokens.js';

describe('JwksTokenVerifier', () => {
  it('returns the user id and username of a valid token', async () => {
    const keys = await createTestKeys();

    const user = await verifierFor(keys).verify(await signToken(keys, { subject: '12' }));

    expect(user).toEqual({ userId: 12, username: 'johnd' });
  });

  it('rejects an invalid token', async () => {
    const keys = await createTestKeys();

    await expect(verifierFor(keys).verify('a.b.c')).rejects.toThrow(InvalidTokenError);
  });

  it('reports the key set as unavailable when the JWKS endpoint cannot be reached', async () => {
    const keys = await createTestKeys();
    const verifier = JwksTokenVerifier.fromJwksUrl(`${DEAD_SERVICE_URL}/.well-known/jwks.json`, {
      issuer: ISSUER,
      audience: AUDIENCE,
    });

    await expect(verifier.verify(await signToken(keys))).rejects.toThrow(KeySetUnavailableError);
  });
});
