import type { User, Username } from '../domain/user/user.js';

/** Checks a username and password against the credentials provider. */
export interface CredentialsVerifier {
  verify(username: Username, password: string): Promise<boolean>;
}

export interface IssuedToken {
  readonly value: string;
  readonly expiresInSeconds: number;
}

/** Creates signed access tokens that other services can verify on their own. */
export interface TokenIssuer {
  issue(user: User): Promise<IssuedToken>;
}
