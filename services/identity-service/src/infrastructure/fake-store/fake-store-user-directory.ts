import type { Logger } from 'pino';

import type { UserDirectory } from '../../domain/user/user-directory.js';
import type { User, UserId, Username } from '../../domain/user/user.js';
import { UpstreamServiceError } from '../../shared/errors/app-error.js';
import type { FakeStoreClient } from './fake-store-client.js';
import { translateUser } from './fake-store-user-translator.js';

const OK = 200;
const NOT_FOUND = 404;
const INVALID_DATA_MESSAGE = 'The identity provider returned invalid data.';

/** Adapter: implements the UserDirectory port with Fake Store's /users endpoints. */
export class FakeStoreUserDirectory implements UserDirectory {
  constructor(
    private readonly client: FakeStoreClient,
    private readonly logger: Logger,
  ) {}

  public async findById(id: UserId): Promise<User | null> {
    const { status, body } = await this.client.request('GET', `/users/${id.toString()}`);

    // Like products, an unknown user id answers "200 OK" with an empty body.
    if (status === NOT_FOUND || body === undefined || body === null) {
      return null;
    }
    this.assertOk(status);
    const translation = translateUser(body);
    if (!translation.ok) {
      this.logger.warn({ userId: id.value, reason: translation.reason }, INVALID_DATA_MESSAGE);
      throw new UpstreamServiceError(INVALID_DATA_MESSAGE);
    }
    return translation.value;
  }

  public async findByUsername(username: Username): Promise<User | null> {
    const { status, body } = await this.client.request('GET', '/users');
    this.assertOk(status);
    if (!Array.isArray(body)) {
      throw new UpstreamServiceError(INVALID_DATA_MESSAGE);
    }

    for (const raw of body) {
      const translation = translateUser(raw);
      if (translation.ok && translation.value.username.equals(username)) {
        return translation.value;
      }
    }
    return null;
  }

  private assertOk(status: number): void {
    if (status !== OK) {
      throw new UpstreamServiceError(`The identity provider answered HTTP ${String(status)}.`);
    }
  }
}
