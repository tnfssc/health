---
name: view-transition-watchdog
description: Route/date state commits through withViewTransition, which force-commits after 450ms if the browser never runs the update callback.
---

`withViewTransition` (src/client/lib/transitions.ts) wraps every navigation and Day Inspector date swap. Chrome only
runs the update callback after it captures a frame of the old state; when no frames are produced (headless Chrome,
throttled renderers) the callback stalls and the route never changes. A 450ms watchdog skips the transition and
commits the update directly, so navigation never depends on animation. Skipped transitions reject `ready` /
`updateCallbackDone` with `AbortError`; those promises are caught on purpose.

Also: chart SVGs measure their container with ResizeObserver and start from a 640px fallback width. They must keep
`w-full max-w-full` in CSS, or the fallback width props open the mobile layout to ~656px before measurement.
