import type { CredentialsVerifier } from '../../application/ports.js';
import type { Username } from '../../domain/user/user.js';
import { UpstreamServiceError } from '../../shared/errors/app-error.js';
import type { FakeStoreClient } from './fake-store-client.js';

const OK = 200;
const CREATED = 201;
const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;

/**
 * Adapter: asks Fake Store's POST /auth/login whether the credentials are valid.
 * Fake Store answers 201 with its own token (which we discard) or 401 when they are wrong.
 */
export class FakeStoreCredentialsVerifier implements CredentialsVerifier {
  constructor(private readonly client: FakeStoreClient) {}

  public async verify(username: Username, password: string): Promise<boolean> {
    const { status } = await this.client.request('POST', '/auth/login', {
      username: username.value,
      password,
    });

    if (status === OK || status === CREATED) {
      return true;
    }
    if (status === UNAUTHORIZED || status === BAD_REQUEST) {
      return false;
    }
    throw new UpstreamServiceError(`The identity provider answered HTTP ${String(status)}.`);
  }
}
