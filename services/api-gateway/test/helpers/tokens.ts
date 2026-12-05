import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
  type JWK,
} from 'jose';

import { JwksTokenVerifier } from '../../src/security/token-verifier.js';

export const ISSUER = 'fakestore-identity';
export const AUDIENCE = 'fakestore-api';

export interface TestKeys {
  readonly privateKey: CryptoKey;
  readonly publicJwk: JWK;
}

export async function createTestKeys(kid = 'test-key'): Promise<TestKeys> {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  return {
    privateKey,
    publicJwk: { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' },
  };
}

export interface TokenOptions {
  readonly subject?: string;
  readonly issuer?: string;
  readonly audience?: string;
  readonly expiresIn?: string | number;
}

/** Signs a token like the identity service does; options allow building invalid ones. */
export function signToken(keys: TestKeys, options: TokenOptions = {}): Promise<string> {
  const { subject = '7', issuer = ISSUER, audience = AUDIENCE, expiresIn = '15m' } = options;
  return new SignJWT({ username: 'johnd' })
    .setProtectedHeader({ alg: 'RS256', kid: keys.publicJwk.kid ?? 'test-key' })
    .setSubject(subject)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(keys.privateKey);
}

export function verifierFor(keys: TestKeys): JwksTokenVerifier {
  return new JwksTokenVerifier(createLocalJWKSet({ keys: [keys.publicJwk] }), {
    issuer: ISSUER,
    audience: AUDIENCE,
  });
}
