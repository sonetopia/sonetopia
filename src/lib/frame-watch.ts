/** Below this a moving picture stutters. A phone that saves power still draws 30. */
const SLOW_FPS = 27
/** The first moments do not count: fonts load, and scenes are drawn for the first time. */
const WARM_UP_MS = 2000
const WINDOW_MS = 1000
/** One bad second is a hiccup; this many of the last few are not. */
const WINDOWS = 5
const SLOW_WINDOWS = 4
/** Nothing is drawn for this long when the page is hidden or the device sleeps. */
const AWAY_MS = 3000

/** Notices when a device cannot keep up with an animation. */
export class FrameWatch {
  private last: number | null = null
  private windowAt = 0
  private frames = 0
  private slow: boolean[] = []

  /** Forgets everything, for when something else keeps the device busy. */
  restart() {
    this.last = null
  }

  /** To be called with every frame. True when the last seconds have been too slow. */
  tick(now: number) {
    if (this.last === null || now - this.last > AWAY_MS) {
      this.last = now
      this.windowAt = now + WARM_UP_MS
      this.frames = 0
      this.slow = []
      return false
    }
    this.last = now
    if (now < this.windowAt) return false
    this.frames += 1
    const passed = now - this.windowAt
    if (passed < WINDOW_MS) return false
    this.slow = [...this.slow, (this.frames * 1000) / passed < SLOW_FPS].slice(-WINDOWS)
    this.windowAt = now
    this.frames = 0
    return this.slow.filter(Boolean).length >= SLOW_WINDOWS
  }
}
