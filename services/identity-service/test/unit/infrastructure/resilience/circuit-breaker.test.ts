import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CircuitBreaker,
  CircuitOpenError,
} from '../../../../src/infrastructure/resilience/circuit-breaker.js';
import { FakeClock } from '../../../helpers/fake-clock.js';

class ServerError extends Error {}
class ClientError extends Error {}

const fail = (): Promise<never> => Promise.reject(new ServerError('server down'));
const succeed = (): Promise<string> => Promise.resolve('ok');

describe('CircuitBreaker', () => {
  let clock: FakeClock;
  let onStateChange: ReturnType<typeof vi.fn<(from: string, to: string) => void>>;
  let breaker: CircuitBreaker;

  beforeEach(() => {
    clock = new FakeClock();
    onStateChange = vi.fn<(from: string, to: string) => void>();
    breaker = new CircuitBreaker({
      failureThreshold: 3,
      resetTimeoutMs: 10_000,
      isFailure: (error) => !(error instanceof ClientError),
      onStateChange,
      now: clock.now,
    });
  });

  async function failTimes(times: number): Promise<void> {
    for (let i = 0; i < times; i++) {
      await expect(breaker.execute(fail)).rejects.toThrow(ServerError);
    }
  }

  it('starts closed and lets calls through', async () => {
    await expect(breaker.execute(succeed)).resolves.toBe('ok');
    expect(breaker.currentState).toBe('CLOSED');
  });

  it('opens after consecutive failures reach the threshold', async () => {
    await failTimes(3);

    expect(breaker.currentState).toBe('OPEN');
    expect(onStateChange).toHaveBeenCalledWith('CLOSED', 'OPEN');
  });

  it('fails fast while open, without calling the dependency', async () => {
    await failTimes(3);
    const operation = vi.fn(succeed);

    const error: unknown = await breaker.execute(operation).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(CircuitOpenError);
    expect((error as CircuitOpenError).retryAfterMs).toBe(10_000);
    expect(operation).not.toHaveBeenCalled();
  });

  it('resets the failure count after a success', async () => {
    await failTimes(2);
    await breaker.execute(succeed);
    await failTimes(2);

    expect(breaker.currentState).toBe('CLOSED');
  });

  it('does not count errors that are not failures of the dependency', async () => {
    for (let i = 0; i < 5; i++) {
      await expect(breaker.execute(() => Promise.reject(new ClientError()))).rejects.toThrow(
        ClientError,
      );
    }

    expect(breaker.currentState).toBe('CLOSED');
  });

  it('counts every error as a failure when no classifier is given', async () => {
    const strictBreaker = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 1000 });

    await expect(strictBreaker.execute(() => Promise.reject(new ClientError()))).rejects.toThrow();

    expect(strictBreaker.currentState).toBe('OPEN');
  });

  it('moves to half-open after the reset timeout and closes on a successful trial', async () => {
    await failTimes(3);
    clock.advance(10_000);

    expect(breaker.currentState).toBe('HALF_OPEN');
    await expect(breaker.execute(succeed)).resolves.toBe('ok');
    expect(breaker.currentState).toBe('CLOSED');
  });

  it('reopens immediately when the half-open trial fails', async () => {
    await failTimes(3);
    clock.advance(10_000);

    await failTimes(1);

    expect(breaker.currentState).toBe('OPEN');
  });

  it('allows only one trial call at a time while half-open', async () => {
    await failTimes(3);
    clock.advance(10_000);
    let finishTrial: (value: string) => void = () => undefined;
    const trial = breaker.execute(
      () =>
        new Promise<string>((resolve) => {
          finishTrial = resolve;
        }),
    );

    await expect(breaker.execute(succeed)).rejects.toThrow(CircuitOpenError);

    finishTrial('ok');
    await expect(trial).resolves.toBe('ok');
    expect(breaker.currentState).toBe('CLOSED');
  });
});
