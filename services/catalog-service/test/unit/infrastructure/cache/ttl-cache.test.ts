import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TtlCache } from '../../../../src/infrastructure/cache/ttl-cache.js';
import { FakeClock } from '../../../helpers/fake-clock.js';

describe('TtlCache', () => {
  let clock: FakeClock;
  let cache: TtlCache<string | null>;

  beforeEach(() => {
    clock = new FakeClock();
    cache = new TtlCache({ ttlMs: 1000, maxEntries: 2, now: clock.now });
  });

  it('returns stored values until they expire', () => {
    cache.set('a', 'value');

    clock.advance(999);
    expect(cache.get('a')).toBe('value');

    clock.advance(1);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('evicts the oldest entry when full', () => {
    cache.set('a', '1');
    cache.set('b', '2');
    cache.set('c', '3');

    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe('2');
    expect(cache.get('c')).toBe('3');
  });

  it('does not store anything when the TTL is zero', () => {
    const disabled = new TtlCache<string>({ ttlMs: 0, maxEntries: 10 });

    disabled.set('a', 'value');

    expect(disabled.get('a')).toBeUndefined();
  });

  it('loads a missing value once and then serves it from the cache', async () => {
    const loader = vi.fn(() => Promise.resolve('loaded'));

    await expect(cache.getOrLoad('a', loader)).resolves.toBe('loaded');
    await expect(cache.getOrLoad('a', loader)).resolves.toBe('loaded');

    expect(loader).toHaveBeenCalledOnce();
  });

  it('caches null values (negative caching)', async () => {
    const loader = vi.fn(() => Promise.resolve(null));

    await cache.getOrLoad('missing', loader);
    await cache.getOrLoad('missing', loader);

    expect(loader).toHaveBeenCalledOnce();
  });

  it('coalesces concurrent loads of the same key', async () => {
    const loader = vi.fn(() => Promise.resolve('loaded'));

    const results = await Promise.all([
      cache.getOrLoad('a', loader),
      cache.getOrLoad('a', loader),
      cache.getOrLoad('a', loader),
    ]);

    expect(results).toEqual(['loaded', 'loaded', 'loaded']);
    expect(loader).toHaveBeenCalledOnce();
  });

  it('does not cache failed loads', async () => {
    const loader = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('recovered');

    await expect(cache.getOrLoad('a', loader)).rejects.toThrow('boom');
    await expect(cache.getOrLoad('a', loader)).resolves.toBe('recovered');
  });

  it('uses the system clock by default', () => {
    const realClockCache = new TtlCache<string>({ ttlMs: 60_000, maxEntries: 10 });

    realClockCache.set('a', 'value');

    expect(realClockCache.get('a')).toBe('value');
  });
});
