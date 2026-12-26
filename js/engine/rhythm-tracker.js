/**
 * FairTyper - Inter-Key Interval (IKI) & Typing Rhythm Tracker
 * Computes keystroke cadence, inter-key intervals, median latency, and Goh-Barabási burstiness.
 * Memory-safe with bounded reservoir sampling for long untimed practice sessions.
 */

export class RhythmTracker {
  /**
   * @param {Object} options
   * @param {number} [options.maxSamples=1000] - maximum stored interval samples in memory
   */
  constructor(options = {}) {
    this.maxSamples = options.maxSamples || 1000;
    this.reset();
  }

  /**
   * Reset all interval counters and buffers
   */
  reset() {
    this.lastTimestamp = null;
    this.count = 0;
    this.sum = 0;
    this.sumSq = 0;
    this.min = Infinity;
    this.max = 0;
    this.intervals = []; // bounded array of interval samples
    this.isPaused = false;
  }

  /**
   * Pause tracking to prevent paused idle duration from inflating interval metrics
   */
  pause() {
    this.isPaused = true;
  }

  /**
   * Resume tracking and re-anchor timestamp
   * @param {number} [timestamp=performance.now()]
   */
  resume(timestamp = performance.now()) {
    this.lastTimestamp = timestamp;
    this.isPaused = false;
  }

  /**
   * Record an accepted keystroke event
   * @param {number} [timestamp=performance.now()]
   * @returns {number|null} interval in milliseconds or null if initial keystroke
   */
  recordKeystroke(timestamp = performance.now()) {
    if (this.isPaused) return null;

    if (this.lastTimestamp === null) {
      // First keystroke: anchor session starting point
      this.lastTimestamp = timestamp;
      return null;
    }

    const interval = timestamp - this.lastTimestamp;
    this.lastTimestamp = timestamp;

    // Discard zero or negative intervals (e.g. synthetic simultaneous duplicate events)
    if (interval <= 0) return null;

    this.count++;
    this.sum += interval;
    this.sumSq += interval * interval;

    if (interval < this.min) this.min = interval;
    if (interval > this.max) this.max = interval;

    // Bounded reservoir sampling to prevent memory leaks in infinite untimed sessions
    if (this.intervals.length < this.maxSamples) {
      this.intervals.push(interval);
    } else {
      const replaceIndex = Math.floor(Math.random() * this.count);
      if (replaceIndex < this.maxSamples) {
        this.intervals[replaceIndex] = interval;
      }
    }

    return interval;
  }

  /**
   * Calculate final cadence and rhythm metrics
   * @returns {{ count: number, mean: number, median: number, min: number, max: number, stdDev: number, burstiness: number, rhythmScore: number }}
   */
  getSummary() {
    if (this.count === 0) {
      return {
        count: 0,
        mean: 0,
        median: 0,
        min: 0,
        max: 0,
        stdDev: 0,
        burstiness: 0,
        rhythmScore: 100
      };
    }

    const mean = this.sum / this.count;
    const variance = Math.max(0, (this.sumSq / this.count) - (mean * mean));
    const stdDev = Math.sqrt(variance);

    // Calculate median from the sorted interval sample
    let median = mean;
    if (this.intervals.length > 0) {
      const sorted = [...this.intervals].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      median = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }

    // Goh-Barabási normalized burstiness parameter: B = (stdDev - mean) / (stdDev + mean) in [-1, 1]
    const denom = stdDev + mean;
    const burstiness = denom > 0 ? (stdDev - mean) / denom : 0;

    // Rhythm consistency percentage: 100 * (1 - (stdDev / mean)), bounded in [0, 100]
    const cv = mean > 0 ? stdDev / mean : 0;
    const rhythmScore = this.count < 3 ? 100 : Math.max(0, Math.min(100, Math.round(100 * (1 - cv))));

    return {
      count: this.count,
      mean: Math.round(mean),
      median: Math.round(median),
      min: this.min === Infinity ? 0 : Math.round(this.min),
      max: Math.round(this.max),
      stdDev: Math.round(stdDev),
      burstiness: Math.round(burstiness * 100) / 100,
      rhythmScore
    };
  }
}
