export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  /** Consecutive failures that open the circuit. */
  readonly failureThreshold: number;
  /** How long the circuit stays open before allowing a trial request. */
  readonly resetTimeoutMs: number;
  /** Decides which errors mean "the dependency is unhealthy" (e.g. not a 404). */
  readonly isFailure?: (error: unknown) => boolean;
  readonly onStateChange?: (from: CircuitState, to: CircuitState) => void;
  /** Injectable clock for deterministic tests. */
  readonly now?: () => number;
}

export class CircuitOpenError extends Error {
  constructor(public readonly retryAfterMs: number) {
    super('Circuit breaker is open; the call was rejected without reaching the dependency.');
    this.name = 'CircuitOpenError';
  }
}

/**
 * Circuit breaker:
 * - CLOSED: calls flow normally; consecutive failures are counted.
 * - OPEN: calls fail immediately (fail fast) so a struggling dependency can recover.
 * - HALF_OPEN: after the reset timeout, one trial call decides whether to close or reopen.
 */
export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private openedAt = 0;
  private trialInFlight = false;

  constructor(private readonly options: CircuitBreakerOptions) {}

  public get currentState(): CircuitState {
    this.moveToHalfOpenIfResetTimeoutElapsed();
    return this.state;
  }

  public async execute<T>(operation: () => Promise<T>): Promise<T> {
    this.moveToHalfOpenIfResetTimeoutElapsed();
    this.rejectIfNotAllowed();

    const isTrial = this.state === 'HALF_OPEN';
    if (isTrial) {
      this.trialInFlight = true;
    }
    try {
      const result = await operation();
      this.recordSuccess();
      return result;
    } catch (error) {
      if (this.isFailure(error)) {
        this.recordFailure();
      } else {
        this.recordSuccess();
      }
      throw error;
    } finally {
      if (isTrial) {
        this.trialInFlight = false;
      }
    }
  }

  private rejectIfNotAllowed(): void {
    if (this.state === 'OPEN' || (this.state === 'HALF_OPEN' && this.trialInFlight)) {
      throw new CircuitOpenError(this.remainingOpenTimeMs());
    }
  }

  private isFailure(error: unknown): boolean {
    return this.options.isFailure?.(error) ?? true;
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.transitionTo('CLOSED');
  }

  private recordFailure(): void {
    this.consecutiveFailures++;
    const shouldOpen =
      this.state === 'HALF_OPEN' || this.consecutiveFailures >= this.options.failureThreshold;
    if (shouldOpen) {
      this.openedAt = this.now();
      this.transitionTo('OPEN');
    }
  }

  private moveToHalfOpenIfResetTimeoutElapsed(): void {
    if (this.state === 'OPEN' && this.remainingOpenTimeMs() === 0) {
      this.transitionTo('HALF_OPEN');
    }
  }

  private remainingOpenTimeMs(): number {
    const elapsed = this.now() - this.openedAt;
    return Math.max(0, this.options.resetTimeoutMs - elapsed);
  }

  private transitionTo(next: CircuitState): void {
    if (this.state === next) {
      return;
    }
    const previous = this.state;
    this.state = next;
    this.options.onStateChange?.(previous, next);
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }
}
