const { DEFAULT_CACHE_TTL_MS, MAX_CACHE_ENTRIES } = require('../config/constants');

/**
 * Bounded in-memory TTL cache for external API responses (geocoding & AQI).
 */
class TtlCache {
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
   * Retrieves a cached value if present and unexpired.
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
   * Stores a value with the configured or custom TTL, evicting the oldest entry if full.
   * @param {string} key
   * @param {*} value
   * @param {number} [customTtlMs]
   * @returns {void}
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
   * Deletes a single cache entry.
   * @param {string} key
   * @returns {void}
   */
  delete(key) {
    this.store.delete(key);
  }

  /**
   * Removes all entries from the cache.
   * @returns {void}
   */
  clear() {
    this.store.clear();
  }

  /**
   * Returns the current number of stored keys.
   * @returns {number}
   */
  get size() {
    return this.store.size;
  }
}

module.exports = { TtlCache };
