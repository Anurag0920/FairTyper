/**
 * FairTyper - High Precision Performance Timer with Pause and Active-Time Tracking
 */
export class PrecisionTimer {
  constructor(options = {}) {
    this.duration = options.duration || 30; // seconds for countdown, or 0 for stopwatch
    this.isCountdown = options.isCountdown !== undefined ? options.isCountdown : true;
    this.onTick = options.onTick || (() => {});
    this.onFinish = options.onFinish || (() => {});

    this.startTime = 0;
    this.accumulatedElapsed = 0; // total active elapsed seconds across pause/resume cycles
    this.elapsedSeconds = 0;
    this.remainingSeconds = this.duration;
    this.isRunning = false;
    this.isPaused = false;
    this.animationFrameId = null;
    this.lastTickSecond = 0;
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.isPaused = false;
    this.startTime = performance.now();
    this.lastTickSecond = 0;
    this.loop();
  }

  /**
   * Pause the active timer; freezes active elapsed time accumulation (Task 1)
   */
  pause() {
    if (!this.isRunning || this.isPaused) return;
    this.accumulatedElapsed += (performance.now() - this.startTime) / 1000;
    this.isPaused = true;
    this.isRunning = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /**
   * Resume the timer from the exact point it was paused without loss of accuracy
   */
  resume() {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.isRunning = true;
    this.startTime = performance.now();
    this.loop();
  }

  loop() {
    if (!this.isRunning) return;

    const now = performance.now();
    this.elapsedSeconds = this.accumulatedElapsed + (now - this.startTime) / 1000;

    if (this.isCountdown) {
      this.remainingSeconds = Math.max(0, this.duration - this.elapsedSeconds);
      this.onTick({
        elapsed: this.elapsedSeconds,
        remaining: this.remainingSeconds,
        displayTime: Math.ceil(this.remainingSeconds)
      });

      if (this.remainingSeconds <= 0) {
        this.stop();
        this.onFinish();
        return;
      }
    } else {
      this.onTick({
        elapsed: this.elapsedSeconds,
        displayTime: Math.floor(this.elapsedSeconds)
      });
    }

    this.animationFrameId = requestAnimationFrame(() => this.loop());
  }

  stop() {
    this.isRunning = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  reset() {
    this.stop();
    this.accumulatedElapsed = 0;
    this.elapsedSeconds = 0;
    this.isPaused = false;
    this.remainingSeconds = this.duration;
    this.lastTickSecond = 0;
  }

  /**
   * Return exact active elapsed seconds, strictly excluding paused duration
   * @returns {number}
   */
  getExactElapsed() {
    if (!this.isRunning) {
      return this.accumulatedElapsed;
    }
    return this.accumulatedElapsed + (performance.now() - this.startTime) / 1000;
  }
}
