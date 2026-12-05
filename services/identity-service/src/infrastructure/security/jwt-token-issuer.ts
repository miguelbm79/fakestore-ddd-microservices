import { randomUUID } from 'node:crypto';

import { SignJWT } from 'jose';

import type { IssuedToken, TokenIssuer } from '../../application/ports.js';
import type { User } from '../../domain/user/user.js';
import { JWT_ALGORITHM, type SigningKey } from './signing-key.js';

const MS_PER_SECOND = 1_000;

export interface JwtTokenIssuerOptions {
  readonly signingKey: SigningKey;
  readonly issuer: string;
  readonly audience: string;
  readonly ttlSeconds: number;
  readonly now?: () => Date;
}

/**
 * Issues short-lived access tokens (JWT, RS256). Claims:
 * - sub: user id (the gateway forwards it as x-customer-id)
 * - iss / aud: who issued the token and who it is for; verifiers check both
 * - iat / exp: issued-at and expiry; jti: unique id for auditing or revocation
 */
export class JwtTokenIssuer implements TokenIssuer {
  constructor(private readonly options: JwtTokenIssuerOptions) {}

  public async issue(user: User): Promise<IssuedToken> {
    const { signingKey, issuer, audience, ttlSeconds } = this.options;
    const nowInSeconds = Math.floor((this.options.now?.() ?? new Date()).getTime() / MS_PER_SECOND);

    const value = await new SignJWT({ username: user.username.value, name: user.displayName })
      .setProtectedHeader({ alg: JWT_ALGORITHM, kid: signingKey.publicJwk.kid, typ: 'JWT' })
      .setSubject(user.id.toString())
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt(nowInSeconds)
      .setExpirationTime(nowInSeconds + ttlSeconds)
      .setJti(randomUUID())
      .sign(signingKey.privateKey);

    return { value, expiresInSeconds: ttlSeconds };
  }
}
