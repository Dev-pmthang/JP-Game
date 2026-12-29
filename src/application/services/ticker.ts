/**
 * Something that calls back repeatedly with the time elapsed since the last
 * call. Starting it returns the function that stops it. The game uses the
 * browser's animation frames; tests supply one they advance by hand.
 */
export type Ticker = (onTick: (elapsedMs: number) => void) => () => void;

/** A stalled frame (tab switch, debugger) must not eat the player's answer time. */
const LONGEST_STEP_MS = 100;

/**
 * Keeps time by the clock instead of by frames, so it goes on while the tab is
 * in the background (more coarsely: browsers slow background timers down). A
 * two-player battle needs that: the other player must not freeze because this
 * one looked away.
 */
export const steadyTicker: Ticker = (onTick) => {
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    onTick(Math.max(0, now - last));
    last = now;
  }, 33);
  return () => clearInterval(timer);
};

export const frameTicker: Ticker = (onTick) => {
  let last = performance.now();
  let frame = requestAnimationFrame(function loop(now) {
    const elapsed = Math.min(Math.max(0, now - last), LONGEST_STEP_MS);
    last = now;
    onTick(elapsed);
    frame = requestAnimationFrame(loop);
  });
  return () => cancelAnimationFrame(frame);
};
