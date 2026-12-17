/**
 * Fast, memory-compact Bloom filter backed by a 32-bit word bitset and
 * Kirsch-Mitzenmacher double hashing (`h1 + i * h2 mod m`) using FNV-1a + Murmur3 mix.
 * Guarantees 0% false negatives for registered items in sub-microsecond O(k) time.
 */
export class BloomFilter {
  private readonly bitCount: number;
  private readonly hashCount: number;
  private readonly words: Uint32Array;
  private itemCount = 0;

  constructor(options?: { expectedItems?: number; falsePositiveRate?: number }) {
    const n = Math.max(64, options?.expectedItems ?? 10_000);
    const p = Math.min(0.25, Math.max(0.0001, options?.falsePositiveRate ?? 0.001));

    const optimalBits = Math.ceil((-n * Math.log(p)) / (Math.LN2 * Math.LN2));
    this.bitCount = Math.max(512, optimalBits);
    this.hashCount = Math.max(2, Math.min(14, Math.round((this.bitCount / n) * Math.LN2)));
    this.words = new Uint32Array(Math.ceil(this.bitCount / 32));
  }

  private static hashPair(value: string): [number, number] {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b1;
    for (let i = 0; i < value.length; i++) {
      const ch = value.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch + i;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    h1 ^= h1 >>> 16;
    h2 = Math.imul(h2 ^ (h2 >>> 13), 0xc2b2ae35);
    h2 ^= h2 >>> 16;
    return [h1 >>> 0, (h2 >>> 0) | 1];
  }

  add(rawValue: string): void {
    const normalized = rawValue.trim().toLowerCase();
    if (!normalized) return;

    const [h1, h2] = BloomFilter.hashPair(normalized);
    for (let i = 0; i < this.hashCount; i++) {
      const bitIndex = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitCount;
      this.words[bitIndex >>> 5] |= 1 << (bitIndex & 31);
    }
    this.itemCount += 1;
  }

  addMany(values: Iterable<string>): void {
    for (const v of values) this.add(v);
  }

  /**
   * Returns `false` if item is guaranteed NOT present; `true` if possibly present.
   */
  mightContain(rawValue: string): boolean {
    const normalized = rawValue.trim().toLowerCase();
    if (!normalized) return false;

    const [h1, h2] = BloomFilter.hashPair(normalized);
    for (let i = 0; i < this.hashCount; i++) {
      const bitIndex = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitCount;
      if ((this.words[bitIndex >>> 5] & (1 << (bitIndex & 31))) === 0) {
        return false;
      }
    }
    return true;
  }

  getStats() {
    return {
      bitCount: this.bitCount,
      hashCount: this.hashCount,
      itemCount: this.itemCount,
      memoryBytes: this.words.byteLength,
    };
  }
}

/**
 * Generates normalized search prefixes (>= 2 chars) so instant typeahead search
 * can reject non-existent queries at the Bloom filter layer in <0.1ms.
 */
export function extractPrefixTokens(
  text: string,
  minPrefixLen = 2,
  maxPrefixLen = 18
): string[] {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= minPrefixLen);
  const tokens: string[] = [];
  for (const word of words) {
    const cap = Math.min(word.length, maxPrefixLen);
    for (let len = minPrefixLen; len <= cap; len++) {
      tokens.push(word.slice(0, len));
    }
  }
  return tokens;
}
