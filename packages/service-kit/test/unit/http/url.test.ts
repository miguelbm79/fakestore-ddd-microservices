import { describe, expect, it } from 'vitest';

import { stripTrailingSlashes } from '../../../src/http/url.js';

describe('stripTrailingSlashes', () => {
  it.each([
    ['https://catalog.internal/', 'https://catalog.internal'],
    ['https://catalog.internal///', 'https://catalog.internal'],
    ['https://catalog.internal/api', 'https://catalog.internal/api'],
    ['/', ''],
    ['', ''],
  ])('%j -> %j', (input, expected) => {
    expect(stripTrailingSlashes(input)).toBe(expected);
  });

  it('runs in linear time on hostile input (no ReDoS)', () => {
    const hostile = `${'/'.repeat(100_000)}x`;

    expect(stripTrailingSlashes(hostile)).toBe(hostile);
  });
});
