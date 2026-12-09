import { flushSync } from "react-dom";

export type TransitionKind = "page" | "day";
export type TransitionDir = "forward" | "back" | "none";

type ViewTransitionLike = { finished: Promise<void> };
type DocumentWithVT = { startViewTransition?: (update: () => void) => ViewTransitionLike };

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
  const root = document.documentElement;
  root.dataset.vt = opts.kind ?? "page";
  root.dataset.vtDir = opts.dir ?? "none";
  active += 1;
  try {
    const vt = doc.startViewTransition(() => {
      flushSync(update);
    });
    vt.finished
      .catch(() => {})
      .finally(() => {
        active -= 1;
        if (active === 0) {
          delete root.dataset.vt;
          delete root.dataset.vtDir;
        }
      });
  } catch {
    active -= 1;
    update();
  }
}
