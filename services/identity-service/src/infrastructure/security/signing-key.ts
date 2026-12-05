import {
  calculateJwkThumbprint,
  exportJWK,
  generateKeyPair,
  importPKCS8,
  type CryptoKey,
  type JWK,
} from 'jose';
import type { Logger } from 'pino';

/** RSA with SHA-256: the issuer signs with a private key; anyone verifies with the public key. */
export const JWT_ALGORITHM = 'RS256';

export interface PublicJwk extends JWK {
  readonly kid: string;
  readonly alg: typeof JWT_ALGORITHM;
  readonly use: 'sig';
}

export interface SigningKey {
  readonly privateKey: CryptoKey;
  /** Published at /.well-known/jwks.json so verifiers can fetch it. */
  readonly publicJwk: PublicJwk;
}

async function toPublicJwk(key: CryptoKey): Promise<PublicJwk> {
  const { kty, n, e } = await exportJWK(key);
  const publicPart: JWK = { kty, n, e };
  // The key id is the JWK thumbprint, so it changes automatically when the key is rotated.
  const kid = await calculateJwkThumbprint(publicPart);
  return { ...publicPart, kid, alg: JWT_ALGORITHM, use: 'sig' };
}

/**
 * Loads the private key from configuration. Without one (development and tests only),
 * generates a temporary key: tokens then stop being valid when the service restarts.
 */
export async function loadSigningKey(
  privateKeyPem: string | null,
  logger: Logger,
): Promise<SigningKey> {
  if (privateKeyPem) {
    const privateKey = await importPKCS8(privateKeyPem, JWT_ALGORITHM, { extractable: true });
    return { privateKey, publicJwk: await toPublicJwk(privateKey) };
  }

  logger.warn('JWT_PRIVATE_KEY is not set: using a temporary signing key (development only)');
  const { privateKey, publicKey } = await generateKeyPair(JWT_ALGORITHM, { extractable: true });
  return { privateKey, publicJwk: await toPublicJwk(publicKey) };
}
