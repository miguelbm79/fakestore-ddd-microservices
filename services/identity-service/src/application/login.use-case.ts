import { UnauthorizedError, UpstreamServiceError } from '@fakestore/service-kit/errors';

import type { UserDirectory } from '../domain/user/user-directory.js';
import { Username } from '../domain/user/user.js';
import { DomainError } from '../domain/shared/domain-error.js';
import type { CredentialsVerifier, TokenIssuer } from './ports.js';
import { toUserView, type UserView } from './user-view.js';

export interface LoginInput {
  readonly username: string;
  readonly password: string;
}

export interface LoginResult {
  readonly accessToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresIn: number;
  readonly user: UserView;
}

export interface LoginDependencies {
  readonly credentials: CredentialsVerifier;
  readonly users: UserDirectory;
  readonly tokens: TokenIssuer;
}

/** Same message for "unknown user" and "wrong password", so attackers cannot probe usernames. */
export class InvalidCredentialsError extends UnauthorizedError {
  constructor() {
    super('Invalid username or password.');
  }
}

function parseUsername(raw: string): Username {
  try {
    return Username.create(raw);
  } catch (error) {
    if (error instanceof DomainError) {
      throw new InvalidCredentialsError();
    }
    throw error;
  }
}

/**
 * Verifies the credentials with the provider, then issues OUR OWN access token.
 * The provider's token is never handed to clients: we control its claims, lifetime and keys.
 */
export class LoginUseCase {
  constructor(private readonly deps: LoginDependencies) {}

  public async execute({ username, password }: LoginInput): Promise<LoginResult> {
    const name = parseUsername(username);

    const isValid = await this.deps.credentials.verify(name, password);
    if (!isValid) {
      throw new InvalidCredentialsError();
    }

    const user = await this.deps.users.findByUsername(name);
    if (!user) {
      throw new UpstreamServiceError('The user directory does not know an authenticated user.');
    }

    const token = await this.deps.tokens.issue(user);
    return {
      accessToken: token.value,
      tokenType: 'Bearer',
      expiresIn: token.expiresInSeconds,
      user: toUserView(user),
    };
  }
}
