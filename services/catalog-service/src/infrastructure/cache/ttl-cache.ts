export interface TtlCacheOptions {
  readonly ttlMs: number;
  readonly maxEntries: number;
  /** Injectable clock for deterministic tests. */
  readonly now?: () => number;
}

interface CacheEntry<V> {
  readonly value: V;
  readonly expiresAt: number;
}

/**
 * Small in-memory cache with time-to-live and a size limit.
 * `getOrLoad` also coalesces concurrent misses: if ten requests ask for the same key
 * at once, the loader runs only once and all ten share its result.
 */
export class TtlCache<V> {
  private readonly entries = new Map<string, CacheEntry<V>>();
  private readonly pendingLoads = new Map<string, Promise<V>>();

  constructor(private readonly options: TtlCacheOptions) {}

  public get(key: string): V | undefined {
    return this.freshEntry(key)?.value;
  }

  public set(key: string, value: V): void {
    if (this.options.ttlMs <= 0) {
      return;
    }
    this.entries.delete(key);
    this.evictOldestIfFull();
    this.entries.set(key, { value, expiresAt: this.now() + this.options.ttlMs });
  }

  public async getOrLoad(key: string, loader: () => Promise<V>): Promise<V> {
    const cached = this.freshEntry(key);
    if (cached) {
      return cached.value;
    }
    const pending = this.pendingLoads.get(key);
    if (pending) {
      return pending;
    }

    const load = loader()
      .then((value) => {
        this.set(key, value);
        return value;
      })
      .finally(() => this.pendingLoads.delete(key));
    this.pendingLoads.set(key, load);
    return load;
  }

  public get size(): number {
    return this.entries.size;
  }

  /** Returns the entry if present and not expired; expired entries are removed. */
  private freshEntry(key: string): CacheEntry<V> | undefined {
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry;
  }

  /** Maps keep insertion order, so the first key is the oldest entry. */
  private evictOldestIfFull(): void {
    if (this.entries.size < this.options.maxEntries) {
      return;
    }
    const oldestKey = this.entries.keys().next().value;
    if (oldestKey !== undefined) {
      this.entries.delete(oldestKey);
    }
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }
}
