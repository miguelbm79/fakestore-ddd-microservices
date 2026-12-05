export interface BackoffOptions {
  /** Delay before the first retry; it doubles on every attempt. */
  readonly baseDelayMs: number;
  /** Upper bound for a single delay. */
  readonly maxDelayMs: number;
  /** Source of randomness in [0, 1). Injectable to make tests deterministic. */
  readonly random?: () => number;
}

export interface RetryOptions extends BackoffOptions {
  /** How many times to retry after the first attempt fails. */
  readonly retries: number;
  /** Only transient errors (timeouts, 5xx) should be retried. */
  readonly shouldRetry: (error: unknown) => boolean;
  readonly onRetry?: (error: unknown, attempt: number, delayMs: number) => void;
  /** Injectable so tests do not have to wait for real time to pass. */
  readonly sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Exponential backoff with "full jitter": a random delay between 0 and base * 2^attempt.
 * Randomness spreads retries from many clients over time, so they do not hit a
 * recovering server all at the same moment (the "thundering herd" problem).
 */
export function computeBackoffDelay(attempt: number, options: BackoffOptions): number {
  const random = options.random ?? Math.random;
  const exponentialDelay = Math.min(options.maxDelayMs, options.baseDelayMs * 2 ** attempt);
  return Math.round(random() * exponentialDelay);
}

export async function withRetry<T>(operation: () => Promise<T>, options: RetryOptions): Promise<T> {
  const sleep = options.sleep ?? defaultSleep;

  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= options.retries || !options.shouldRetry(error)) {
        throw error;
      }
      const delayMs = computeBackoffDelay(attempt, options);
      options.onRetry?.(error, attempt + 1, delayMs);
      await sleep(delayMs);
    }
  }
}
