interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Sharded bounded LRU + TTL cache with built-in Singleflight coalescing
 * to absorb thundering herds under heavy parallel load without DB spikes.
 */
export class ShardedLRUCache<T> {
  private readonly shardCount: number;
  private readonly maxPerShard: number;
  private readonly shards: Array<Map<string, CacheEntry<T>>>;
  private readonly inflight = new Map<string, Promise<T>>();

  private hits = 0;
  private misses = 0;
  private coalesced = 0;

  constructor(options?: { shardCount?: number; maxEntries?: number }) {
    const requestedShards = options?.shardCount ?? 32;
    // Normalize shardCount to power of 2 for bitmask indexing.
    let pow = 1;
    while (pow < requestedShards) pow <<= 1;
    this.shardCount = pow;

    const total = Math.max(this.shardCount, options?.maxEntries ?? 4096);
    this.maxPerShard = Math.max(8, Math.ceil(total / this.shardCount));
    this.shards = Array.from({ length: this.shardCount }, () => new Map());
  }

  private shardIndex(key: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) {
      hash ^= key.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return hash & (this.shardCount - 1);
  }

  get(key: string): { found: true; value: T } | { found: false } {
    const shard = this.shards[this.shardIndex(key)];
    const entry = shard.get(key);
    if (!entry) return { found: false };

    if (entry.expiresAt <= Date.now()) {
      shard.delete(key);
      return { found: false };
    }

    // Touch key to mark most recently used in O(1).
    shard.delete(key);
    shard.set(key, entry);
    this.hits += 1;
    return { found: true, value: entry.value };
  }

  set(key: string, value: T, ttlMs: number): void {
    const shard = this.shards[this.shardIndex(key)];
    if (shard.has(key)) {
      shard.delete(key);
    } else if (shard.size >= this.maxPerShard) {
      const oldestKey = shard.keys().next().value;
      if (oldestKey !== undefined) shard.delete(oldestKey);
    }
    shard.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  delete(key: string): void {
    this.shards[this.shardIndex(key)].delete(key);
  }

  clear(): void {
    for (const shard of this.shards) shard.clear();
  }

  /**
   * Cache read + automatic Singleflight request coalescing for concurrent misses.
   */
  async getOrLoad(
    key: string,
    loader: () => Promise<T>,
    ttlMs: number
  ): Promise<T> {
    const cached = this.get(key);
    if (cached.found) return cached.value;

    const existingPromise = this.inflight.get(key);
    if (existingPromise) {
      this.coalesced += 1;
      return existingPromise;
    }

    this.misses += 1;
    const promise = loader()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    return promise;
  }

  getMetrics() {
    let size = 0;
    for (const shard of this.shards) size += shard.size;
    return {
      shards: this.shardCount,
      size,
      hits: this.hits,
      misses: this.misses,
      coalesced: this.coalesced,
    };
  }
}
