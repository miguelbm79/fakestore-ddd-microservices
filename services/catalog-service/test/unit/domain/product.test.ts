import { describe, expect, it } from 'vitest';

import { CategoryName } from '../../../src/domain/category/category-name.js';
import { DomainError } from '../../../src/domain/shared/domain-error.js';
import { aProduct } from '../../fixtures/products.js';

describe('Product', () => {
  it('trims its title and description', () => {
    const product = aProduct({ title: '  Backpack  ', description: '  Roomy  ' });

    expect(product.title).toBe('Backpack');
    expect(product.description).toBe('Roomy');
  });

  it.each(['', '   ', 'x'.repeat(201)])('rejects the title "%s"', (title) => {
    expect(() => aProduct({ title })).toThrow(DomainError);
  });

  it.each(['not a url', 'ftp://files.example.com/a.png'])('rejects the image "%s"', (imageUrl) => {
    expect(() => aProduct({ imageUrl })).toThrow(DomainError);
  });

  it('accepts plain http image URLs', () => {
    expect(aProduct({ imageUrl: 'http://example.com/a.png' }).imageUrl).toBe(
      'http://example.com/a.png',
    );
  });

  it('knows which category it belongs to', () => {
    const product = aProduct({ category: 'jewelery' });

    expect(product.belongsTo(CategoryName.create('Jewelery'))).toBe(true);
    expect(product.belongsTo(CategoryName.create('electronics'))).toBe(false);
  });

  it('is identified by its id, not by its attributes', () => {
    const original = aProduct({ id: 1, title: 'Old title' });
    const renamed = aProduct({ id: 1, title: 'New title' });
    const other = aProduct({ id: 2, title: 'Old title' });

    expect(original.equals(renamed)).toBe(true);
    expect(original.equals(other)).toBe(false);
  });

  it('exposes its attributes', () => {
    const product = aProduct({ id: 9 });

    expect(product.id.value).toBe(9);
    expect(product.price.amountInCents).toBe(1050);
    expect(product.category.value).toBe('electronics');
    expect(product.rating.rate).toBe(4);
  });
});
