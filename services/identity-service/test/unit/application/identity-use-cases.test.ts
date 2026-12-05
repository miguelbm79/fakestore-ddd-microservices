import { describe, expect, it, vi } from 'vitest';

import { GetUserProfileUseCase } from '../../../src/application/get-user-profile.use-case.js';
import { InvalidCredentialsError, LoginUseCase } from '../../../src/application/login.use-case.js';
import type { CredentialsVerifier, TokenIssuer } from '../../../src/application/ports.js';
import type { UserDirectory } from '../../../src/domain/user/user-directory.js';
import { User, UserId, type Username } from '../../../src/domain/user/user.js';
import { Username as UsernameVO } from '../../../src/domain/user/user.js';
import { NotFoundError, UpstreamServiceError } from '../../../src/shared/errors/app-error.js';

const JOHN = User.create({
  id: UserId.create(1),
  username: UsernameVO.create('johnd'),
  email: 'john@gmail.com',
  firstName: 'john',
  lastName: 'doe',
});

class InMemoryUserDirectory implements UserDirectory {
  constructor(private readonly users: readonly User[]) {}

  public findById(id: UserId): Promise<User | null> {
    return Promise.resolve(this.users.find((user) => user.id.equals(id)) ?? null);
  }

  public findByUsername(username: Username): Promise<User | null> {
    return Promise.resolve(this.users.find((user) => user.username.equals(username)) ?? null);
  }
}

const credentials: CredentialsVerifier = {
  verify: (username, password) =>
    Promise.resolve(username.value === 'johnd' && password === 'secret'),
};

const tokens: TokenIssuer = {
  issue: (user) =>
    Promise.resolve({ value: `token-for-${user.id.toString()}`, expiresInSeconds: 900 }),
};

function loginWith(users: readonly User[] = [JOHN]): LoginUseCase {
  return new LoginUseCase({ credentials, users: new InMemoryUserDirectory(users), tokens });
}

describe('LoginUseCase', () => {
  it('returns an access token and the public profile', async () => {
    const result = await loginWith().execute({ username: 'johnd', password: 'secret' });

    expect(result).toEqual({
      accessToken: 'token-for-1',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 1,
        username: 'johnd',
        email: 'john@gmail.com',
        firstName: 'john',
        lastName: 'doe',
        displayName: 'John Doe',
      },
    });
  });

  it.each([
    { name: 'a wrong password', username: 'johnd', password: 'nope' },
    { name: 'an unknown user', username: 'ghost', password: 'secret' },
    { name: 'a malformed username', username: 'a b', password: 'secret' },
  ])('rejects $name with the same generic error', async ({ username, password }) => {
    await expect(loginWith().execute({ username, password })).rejects.toThrow(
      new InvalidCredentialsError(),
    );
  });

  it('does not call the provider when the username is malformed', async () => {
    const verify = vi.spyOn(credentials, 'verify');

    await expect(loginWith().execute({ username: '??', password: 'x' })).rejects.toThrow(
      InvalidCredentialsError,
    );
    expect(verify).not.toHaveBeenCalled();
  });

  it('fails when the provider accepts credentials of a user the directory does not know', async () => {
    await expect(loginWith([]).execute({ username: 'johnd', password: 'secret' })).rejects.toThrow(
      UpstreamServiceError,
    );
  });
});

describe('GetUserProfileUseCase', () => {
  it('returns the profile of an existing user', async () => {
    const profile = await new GetUserProfileUseCase(new InMemoryUserDirectory([JOHN])).execute({
      userId: 1,
    });

    expect(profile.displayName).toBe('John Doe');
  });

  it('fails with NotFoundError for an unknown user', async () => {
    await expect(
      new GetUserProfileUseCase(new InMemoryUserDirectory([])).execute({ userId: 9 }),
    ).rejects.toThrow(NotFoundError);
  });
});
