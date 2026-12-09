import { flushSync } from "react-dom";

export type TransitionKind = "page" | "day";
export type TransitionDir = "forward" | "back" | "none";

type ViewTransitionLike = {
  finished: Promise<void>;
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition?: () => void;
};
type DocumentWithVT = { startViewTransition?: (update: () => void) => ViewTransitionLike };

// If the browser hasn't run our update this long after starting (e.g. no frames are
// being produced), commit the state anyway — navigation must never wait on an animation.
const UPDATE_WATCHDOG_MS = 450;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

let active = 0;

/**
 * Run a React state update inside a View Transition when the browser supports it.
 * Falls back to a plain synchronous update (no animation) otherwise, or when the
 * user prefers reduced motion. `kind`/`dir` are exposed on <html> as data
 * attributes so CSS can choose the animation (see index.css).
 */
export function withViewTransition(
  update: () => void,
  opts: { kind?: TransitionKind; dir?: TransitionDir } = {},
): void {
  const doc = document as unknown as DocumentWithVT;
  if (!doc.startViewTransition || prefersReducedMotion() || document.visibilityState !== "visible") {
    update();
    return;
  }

  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    flushSync(update);
  };

  const root = document.documentElement;
  root.dataset.vt = opts.kind ?? "page";
  root.dataset.vtDir = opts.dir ?? "none";
  active += 1;
  const settle = () => {
    active -= 1;
    if (active === 0) {
      delete root.dataset.vt;
      delete root.dataset.vtDir;
    }
  };

  let vt: ViewTransitionLike;
  try {
    vt = doc.startViewTransition(run);
  } catch {
    settle();
    run();
    return;
  }
  // A newer transition (or the watchdog) may skip this one; that's expected, not an error.
  vt.ready.catch(() => {});
  vt.updateCallbackDone.catch(() => {});
  vt.finished.catch(() => {}).finally(settle);

  setTimeout(() => {
    if (done) return;
    vt.skipTransition?.();
    run();
  }, UPDATE_WATCHDOG_MS);
}
