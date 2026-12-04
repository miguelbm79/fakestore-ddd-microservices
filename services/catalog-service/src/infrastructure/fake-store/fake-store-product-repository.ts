import type { Logger } from 'pino';

import type { CategoryName } from '../../domain/category/category-name.js';
import type { Product } from '../../domain/product/product.js';
import type { ProductId } from '../../domain/product/product-id.js';
import type { ProductQuery, ProductRepository } from '../../domain/product/product-repository.js';
import { UpstreamServiceError } from '../../shared/errors/app-error.js';
import type { FakeStoreClient } from './fake-store-client.js';
import { translateProduct } from './fake-store-translator.js';

const INVALID_DATA_MESSAGE = 'The product catalog provider returned invalid data.';

/** Adapter: implements the ProductRepository port on top of Fake Store API. */
export class FakeStoreProductRepository implements ProductRepository {
  constructor(
    private readonly client: FakeStoreClient,
    private readonly logger: Logger,
  ) {}

  public findAll(query: ProductQuery): Promise<readonly Product[]> {
    return this.fetchProductList('/products', query);
  }

  public findByCategory(category: CategoryName, query: ProductQuery): Promise<readonly Product[]> {
    return this.fetchProductList(`/products/category/${encodeURIComponent(category.value)}`, query);
  }

  public async findById(id: ProductId): Promise<Product | null> {
    const body = await this.client.getJson(`/products/${id.toString()}`);

    // Fake Store answers an unknown id with "200 OK" and an empty body, not with a 404.
    if (body === undefined || body === null) {
      return null;
    }

    const translation = translateProduct(body);
    if (!translation.ok) {
      this.logger.warn({ productId: id.value, reason: translation.reason }, INVALID_DATA_MESSAGE);
      throw new UpstreamServiceError(INVALID_DATA_MESSAGE);
    }
    return translation.value;
  }

  private async fetchProductList(path: string, query: ProductQuery): Promise<readonly Product[]> {
    const body = await this.client.getJson(path, { limit: query.limit, sort: query.sort });

    if (!Array.isArray(body)) {
      this.logger.warn({ path }, 'Fake Store product list is not an array');
      throw new UpstreamServiceError(INVALID_DATA_MESSAGE);
    }
    return body.flatMap((item: unknown) => this.translateOrSkip(item));
  }

  /** One malformed product should not break the whole listing: skip it and log why. */
  private translateOrSkip(item: unknown): Product[] {
    const translation = translateProduct(item);
    if (translation.ok) {
      return [translation.value];
    }
    this.logger.warn({ reason: translation.reason }, 'Skipping invalid product from Fake Store');
    return [];
  }
}
