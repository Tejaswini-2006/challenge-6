import { DEFAULT_CACHE_TTL_MS, MAX_CACHE_ENTRIES } from '../config/constants.js';

/**
 * Simple bounded in-memory TTL cache for external API responses (geocoding & AQI).
 */
export class TtlCache {
  /**
   * @param {number} [ttlMs=DEFAULT_CACHE_TTL_MS] - Time-to-live in milliseconds.
   * @param {number} [maxEntries=MAX_CACHE_ENTRIES] - Maximum cached keys before evicting oldest.
   */
  constructor(ttlMs = DEFAULT_CACHE_TTL_MS, maxEntries = MAX_CACHE_ENTRIES) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.store = new Map();
  }

  /**
   * Retrieve a cached value if present and not expired.
   * @param {string} key
   * @returns {*|null}
   */
  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  /**
   * Store a value with configured TTL.
   * @param {string} key
   * @param {*} value
   * @param {number} [customTtlMs]
   */
  set(key, value, customTtlMs) {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    const ttl = typeof customTtlMs === 'number' && customTtlMs > 0 ? customTtlMs : this.ttlMs;
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttl,
      storedAt: Date.now(),
    });
  }

  /**
   * Delete a single key.
   * @param {string} key
   */
  delete(key) {
    this.store.delete(key);
  }

  /**
   * Clear all cached entries.
   */
  clear() {
    this.store.clear();
  }

  /**
   * Current number of stored entries.
   * @returns {number}
   */
  get size() {
    return this.store.size;
  }
}
