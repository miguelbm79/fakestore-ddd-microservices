import type { Logger } from 'pino';

import type { CategoryName } from '../../domain/category/category-name.js';
import type { CategoryRepository } from '../../domain/category/category-repository.js';
import { UpstreamServiceError } from '../../shared/errors/app-error.js';
import type { FakeStoreClient } from './fake-store-client.js';
import { translateCategory } from './fake-store-translator.js';

/** Adapter: implements the CategoryRepository port on top of Fake Store API. */
export class FakeStoreCategoryRepository implements CategoryRepository {
  constructor(
    private readonly client: FakeStoreClient,
    private readonly logger: Logger,
  ) {}

  public async findAll(): Promise<readonly CategoryName[]> {
    const body = await this.client.getJson('/products/categories');

    if (!Array.isArray(body)) {
      this.logger.warn('Fake Store category list is not an array');
      throw new UpstreamServiceError('The product catalog provider returned invalid data.');
    }

    return body.flatMap((item: unknown) => {
      const translation = translateCategory(item);
      if (translation.ok) {
        return [translation.value];
      }
      this.logger.warn({ reason: translation.reason }, 'Skipping invalid category from Fake Store');
      return [];
    });
  }
}
