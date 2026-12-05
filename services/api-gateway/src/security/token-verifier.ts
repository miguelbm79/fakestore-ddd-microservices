import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface AuthenticatedUser {
  readonly userId: number;
  readonly username: string | undefined;
}

export interface TokenVerifier {
  verify(token: string): Promise<AuthenticatedUser>;
}

/** The token is missing, malformed, expired, for another audience or badly signed. */
export class InvalidTokenError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'InvalidTokenError';
  }
}

/** The public keys could not be fetched, so no token can be verified right now. */
export class KeySetUnavailableError extends Error {
  constructor(options?: ErrorOptions) {
    super('The JSON Web Key Set is unavailable.', options);
    this.name = 'KeySetUnavailableError';
  }
}

export interface TokenVerifierOptions {
  readonly issuer: string;
  readonly audience: string;
}

const JWKS_TIMEOUT_MS = 2_000;
const JWKS_COOLDOWN_MS = 30_000;
const JWKS_CACHE_MAX_AGE_MS = 600_000;

function isKeySetProblem(error: unknown): boolean {
  return (
    !(error instanceof errors.JOSEError) ||
    error instanceof errors.JWKSTimeout ||
    error instanceof errors.JWKSInvalid
  );
}

function toUserId(subject: string | undefined): number {
  const userId = Number(subject);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new InvalidTokenError('The token subject is not a valid user id.');
  }
  return userId;
}

/**
 * Verifies RS256 access tokens locally with the identity service's public keys (JWKS).
 * Keys are cached and refetched when an unknown key id appears, so key rotation needs
 * no gateway restart, and the identity service is not called on every request.
 */
export class JwksTokenVerifier implements TokenVerifier {
  constructor(
    private readonly getKey: JWTVerifyGetKey,
    private readonly options: TokenVerifierOptions,
  ) {}

  public static fromJwksUrl(jwksUrl: string, options: TokenVerifierOptions): JwksTokenVerifier {
    const keySet = createRemoteJWKSet(new URL(jwksUrl), {
      timeoutDuration: JWKS_TIMEOUT_MS,
      cooldownDuration: JWKS_COOLDOWN_MS,
      cacheMaxAge: JWKS_CACHE_MAX_AGE_MS,
    });
    return new JwksTokenVerifier(keySet, options);
  }

  public async verify(token: string): Promise<AuthenticatedUser> {
    try {
      const { payload } = await jwtVerify(token, this.getKey, {
        issuer: this.options.issuer,
        audience: this.options.audience,
        algorithms: ['RS256'],
      });
      return {
        userId: toUserId(payload.sub),
        username: typeof payload.username === 'string' ? payload.username : undefined,
      };
    } catch (error) {
      if (error instanceof InvalidTokenError) {
        throw error;
      }
      if (isKeySetProblem(error)) {
        throw new KeySetUnavailableError({ cause: error });
      }
      throw new InvalidTokenError('The access token is invalid or expired.', { cause: error });
    }
  }
}
