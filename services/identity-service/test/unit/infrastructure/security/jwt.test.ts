import {
  createLocalJWKSet,
  decodeProtectedHeader,
  exportPKCS8,
  generateKeyPair,
  jwtVerify,
} from 'jose';
import { describe, expect, it, vi } from 'vitest';

import { User, UserId, Username } from '../../../../src/domain/user/user.js';
import { JwtTokenIssuer } from '../../../../src/infrastructure/security/jwt-token-issuer.js';
import { loadSigningKey } from '../../../../src/infrastructure/security/signing-key.js';
import { createSilentLogger } from '../../../helpers/silent-logger.js';

const JOHN = User.create({
  id: UserId.create(1),
  username: Username.create('johnd'),
  email: 'john@gmail.com',
  firstName: 'john',
  lastName: 'doe',
});

const ISSUER = 'fakestore-identity';
const AUDIENCE = 'fakestore-api';

describe('signing key', () => {
  it('generates a temporary key and warns when none is configured', async () => {
    const logger = createSilentLogger();
    const warn = vi.spyOn(logger, 'warn');

    const key = await loadSigningKey(null, logger);

    expect(key.publicJwk).toMatchObject({ kty: 'RSA', alg: 'RS256', use: 'sig' });
    expect(key.publicJwk).not.toHaveProperty('d');
    expect(warn).toHaveBeenCalledOnce();
  });

  it('loads a configured PKCS#8 key with a stable key id', async () => {
    const { privateKey } = await generateKeyPair('RS256', { extractable: true });
    const pem = await exportPKCS8(privateKey);

    const first = await loadSigningKey(pem, createSilentLogger());
    const second = await loadSigningKey(pem, createSilentLogger());

    expect(first.publicJwk.kid).toBe(second.publicJwk.kid);
    expect(first.publicJwk).not.toHaveProperty('d');
  });
});

describe('JwtTokenIssuer', () => {
  it('issues a token that verifies with the published public key', async () => {
    const signingKey = await loadSigningKey(null, createSilentLogger());
    const issuer = new JwtTokenIssuer({
      signingKey,
      issuer: ISSUER,
      audience: AUDIENCE,
      ttlSeconds: 900,
    });

    const token = await issuer.issue(JOHN);
    const { payload } = await jwtVerify(
      token.value,
      createLocalJWKSet({ keys: [signingKey.publicJwk] }),
      { issuer: ISSUER, audience: AUDIENCE, algorithms: ['RS256'] },
    );

    expect(token.expiresInSeconds).toBe(900);
    expect(payload).toMatchObject({ sub: '1', username: 'johnd', name: 'John Doe' });
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(900);
    expect(payload.jti).toEqual(expect.any(String));
    expect(decodeProtectedHeader(token.value)).toMatchObject({
      alg: 'RS256',
      kid: signingKey.publicJwk.kid,
    });
  });

  it('issues tokens that expire', async () => {
    const signingKey = await loadSigningKey(null, createSilentLogger());
    const issuer = new JwtTokenIssuer({
      signingKey,
      issuer: ISSUER,
      audience: AUDIENCE,
      ttlSeconds: 60,
      now: () => new Date('2020-01-01T00:00:00Z'),
    });

    const token = await issuer.issue(JOHN);

    await expect(
      jwtVerify(token.value, createLocalJWKSet({ keys: [signingKey.publicJwk] })),
    ).rejects.toThrow(/exp/);
  });
});
