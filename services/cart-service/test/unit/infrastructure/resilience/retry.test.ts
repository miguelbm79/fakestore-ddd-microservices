import { describe, expect, it, vi } from 'vitest';

import {
  computeBackoffDelay,
  withRetry,
  type RetryOptions,
} from '../../../../src/infrastructure/resilience/retry.js';

class TransientError extends Error {}
class PermanentError extends Error {}

function options(overrides: Partial<RetryOptions> = {}): RetryOptions {
  return {
    retries: 2,
    baseDelayMs: 100,
    maxDelayMs: 1000,
    random: () => 1,
    shouldRetry: (error) => error instanceof TransientError,
    sleep: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

describe('computeBackoffDelay', () => {
  it('doubles the delay on each attempt', () => {
    const backoff = { baseDelayMs: 100, maxDelayMs: 10_000, random: () => 1 };

    expect([0, 1, 2, 3].map((attempt) => computeBackoffDelay(attempt, backoff))).toEqual([
      100, 200, 400, 800,
    ]);
  });

  it('never exceeds the maximum delay', () => {
    expect(computeBackoffDelay(10, { baseDelayMs: 100, maxDelayMs: 500, random: () => 1 })).toBe(
      500,
    );
  });

  it('applies full jitter between zero and the exponential delay', () => {
    expect(
      computeBackoffDelay(2, { baseDelayMs: 100, maxDelayMs: 10_000, random: () => 0.5 }),
    ).toBe(200);
    expect(computeBackoffDelay(2, { baseDelayMs: 100, maxDelayMs: 10_000, random: () => 0 })).toBe(
      0,
    );
  });

  it('uses Math.random by default', () => {
    const delay = computeBackoffDelay(1, { baseDelayMs: 100, maxDelayMs: 1000 });

    expect(delay).toBeGreaterThanOrEqual(0);
    expect(delay).toBeLessThanOrEqual(200);
  });
});

describe('withRetry', () => {
  it('returns the result when the first attempt succeeds', async () => {
    const operation = vi.fn(() => Promise.resolve('ok'));

    await expect(withRetry(operation, options())).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledOnce();
  });

  it('retries transient errors and succeeds', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new TransientError())
      .mockResolvedValueOnce('ok');
    const onRetry = vi.fn();

    await expect(withRetry(operation, options({ onRetry }))).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledWith(expect.any(TransientError), 1, 100);
  });

  it('gives up after the configured number of retries', async () => {
    const operation = vi.fn(() => Promise.reject(new TransientError('still down')));

    await expect(withRetry(operation, options({ retries: 2 }))).rejects.toThrow('still down');
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it('does not retry permanent errors', async () => {
    const operation = vi.fn(() => Promise.reject(new PermanentError('bad request')));

    await expect(withRetry(operation, options())).rejects.toThrow('bad request');
    expect(operation).toHaveBeenCalledOnce();
  });

  it('waits for real time when no sleep function is given', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new TransientError())
      .mockResolvedValueOnce('ok');
    const { sleep: _sleep, ...withoutSleep } = options({ baseDelayMs: 1 });

    await expect(withRetry(operation, withoutSleep)).resolves.toBe('ok');
  });
});
