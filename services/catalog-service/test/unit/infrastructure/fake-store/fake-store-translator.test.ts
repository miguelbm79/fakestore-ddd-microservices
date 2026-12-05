import { describe, expect, it } from 'vitest';

import {
  translateCategory,
  translateProduct,
} from '../../../../src/infrastructure/fake-store/fake-store-translator.js';
import { backpackPayload } from '../../../fixtures/fake-store-payloads.js';

describe('translateProduct', () => {
  it('maps a Fake Store product into the domain model', () => {
    const translation = translateProduct(backpackPayload);

    expect(translation.ok).toBe(true);
    if (!translation.ok) return;
    const product = translation.value;
    expect(product.id.value).toBe(1);
    expect(product.price.amountInCents).toBe(10995);
    expect(product.price.currency).toBe('USD');
    expect(product.category.value).toBe("men's clothing");
    expect(product.imageUrl).toBe(backpackPayload.image);
    expect(product.rating.rate).toBeCloseTo(3.9, 10);
  });

  it('ignores unknown fields (tolerant reader)', () => {
    expect(translateProduct({ ...backpackPayload, discount: 10 }).ok).toBe(true);
  });

  it('uses an empty rating when Fake Store omits it', () => {
    const withoutRating: Record<string, unknown> = { ...backpackPayload };
    delete withoutRating.rating;
    const translation = translateProduct(withoutRating);

    expect(translation.ok && translation.value.rating.count).toBe(0);
  });

  it('rejects payloads that do not match the Fake Store contract', () => {
    const translation = translateProduct({ ...backpackPayload, price: '109.95' });

    expect(translation.ok).toBe(false);
    expect(!translation.ok && translation.reason).toContain('price');
  });

  it('rejects payloads that break domain rules', () => {
    const translation = translateProduct({ ...backpackPayload, price: -5 });

    expect(translation).toEqual({
      ok: false,
      reason: 'Money amount must be a non-negative number, received -5.',
    });
  });
});

describe('translateCategory', () => {
  it('maps a category name', () => {
    const translation = translateCategory('Electronics');

    expect(translation.ok && translation.value.value).toBe('electronics');
  });

  it.each([42, null, ''])('rejects %s', (raw) => {
    expect(translateCategory(raw).ok).toBe(false);
  });
});
