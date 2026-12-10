import { ArrowRight } from "lucide-react";
import { BrandMark } from "../components/BrandMark.tsx";

const SEGMENTS: Array<{ w: number; color: string; label: string }> = [
  { w: 9, color: "var(--color-light)", label: "Light sleep" },
  { w: 8, color: "var(--color-deep)", label: "Deep sleep" },
  { w: 6, color: "var(--color-rem)", label: "REM" },
  { w: 10, color: "var(--color-light)", label: "Light sleep" },
  { w: 5, color: "var(--color-deep)", label: "Deep sleep" },
  { w: 7, color: "var(--color-rem)", label: "REM" },
  { w: 2, color: "var(--color-awake)", label: "Awake" },
  { w: 23, color: "var(--color-steps)", label: "Active movement" },
  { w: 11, color: "var(--color-hr)", label: "Workout split" },
  { w: 19, color: "#15803d", label: "Evening recovery" },
];

export function Landing({ authError, rejectedEmail }: { authError: string | null; rejectedEmail: string | null }) {
  return (
    <div className="grid min-h-dvh bg-ink-0 text-paper lg:grid-cols-[440px_1fr]">
      {/* Left pure-black sign-in column */}
      <div className="flex flex-col justify-between border-b border-line bg-ink-0 px-7 pb-8 pt-[max(2rem,env(safe-area-inset-top))] sm:px-12 lg:border-b-0 lg:border-r lg:py-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8" />
            <span className="text-[19px] font-bold tracking-[-0.025em] text-paper">Health</span>
          </div>
          <span className="rounded-md border border-line bg-ink-1 px-2.5 py-1 font-mono text-[11px] text-muted">
            Invite only
          </span>
        </div>

        <div className="my-12 space-y-6 lg:my-0">
          <h1 className="text-[36px] font-bold leading-[1.06] tracking-[-0.03em] text-paper sm:text-[42px]">
            Your wearable data, clear at a glance.
          </h1>
          <p className="max-w-sm text-[15px] leading-relaxed text-muted">
            See your sleep, heart rate, workouts, and trends in one place — and connect them to Claude, ChatGPT, or
            Cursor.
          </p>

          <div className="space-y-3 pt-2">
            {authError && (
              <div className="rise-in rounded-xl border border-bad/35 bg-bad/10 px-4 py-3 text-[13px] leading-relaxed text-[#fecaca]">
                {authError === "not_invited" ? (
                  <>
                    <strong className="font-semibold text-white">Invite required</strong>
                    {rejectedEmail ? (
                      <>
                        {" "}
                        for <span className="font-mono text-[12px] text-white">{rejectedEmail}</span>
                      </>
                    ) : null}
                    . Ask for access before signing in.
                  </>
                ) : (
                  <>Sign-in didn’t finish. Please try again.</>
                )}
              </div>
            )}

            <a
              href="/auth/google/start"
              className="group flex h-12 w-full items-center justify-between rounded-xl bg-paper px-4 text-[14px] font-semibold text-ink-0 transition-colors hover:bg-[#e8e8ec] active:scale-[0.99]"
            >
              <span className="flex items-center gap-3">
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                Sign in with Google
              </span>
              <ArrowRight className="h-4 w-4 text-ink-0 transition-transform group-hover:translate-x-0.5" />
            </a>

            <p className="text-[12px] text-faint">
              You’ll connect your watch or tracker after signing in.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-line pt-5 text-[12px] text-faint">
          <span>Private by default</span>
          <span>Delete your data anytime</span>
        </div>
      </div>

      {/* Right preview panel on pure black */}
      <div className="flex items-center justify-center bg-ink-0 px-5 py-12 sm:px-10 lg:px-16">
        <div className="w-full max-w-[600px] space-y-5">
          <div className="panel overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-line px-6 py-4">
              <span className="text-[15px] font-semibold tracking-[-0.015em] text-paper">Today</span>
              <span className="font-mono text-[12px] text-faint">00:00 — 24:00</span>
            </div>

            <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
              <div className="px-5 py-4">
                <div className="text-[12px] font-medium text-muted">Sleep</div>
                <div className="mt-1.5 font-mono text-[24px] font-semibold tracking-[-0.03em] text-paper tabular sm:text-[28px]">
                  8h 14m
                </div>
                <div className="mt-1 font-mono text-[11px] text-sleep">94% efficiency</div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[12px] font-medium text-muted">Resting HR</div>
                <div className="mt-1.5 font-mono text-[24px] font-semibold tracking-[-0.03em] text-hr tabular sm:text-[28px]">
                  64 <span className="text-[13px] font-medium text-faint">bpm</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-good">-2 vs 30d</div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[12px] font-medium text-muted">Steps</div>
                <div className="mt-1.5 font-mono text-[24px] font-semibold tracking-[-0.03em] text-steps tabular sm:text-[28px]">
                  12,480
                </div>
                <div className="mt-1 font-mono text-[11px] text-muted">8.9 km</div>
              </div>
            </div>

            <div className="space-y-3 px-6 py-5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-paper">Daily rhythm</span>
                <span className="font-mono text-[11px] text-faint">Sleep · Movement · Workout</span>
              </div>
              <div className="flex h-7 w-full gap-[3px] overflow-hidden rounded-lg bg-ink-2 p-1">
                {SEGMENTS.map((seg, i) => (
                  <div
                    key={i}
                    title={seg.label}
                    className="h-full rounded-[4px]"
                    style={{ width: `${seg.w}%`, backgroundColor: seg.color }}
                  />
                ))}
              </div>
              <div className="flex justify-between font-mono text-[11px] text-faint">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>24:00</span>
              </div>
            </div>

            <div className="border-t border-line bg-ink-2/60 px-6 py-4">
              <div className="flex items-center justify-between text-[12px] text-muted">
                <span className="font-medium text-paper">Ask your AI</span>
                <span className="text-[11.5px] text-faint">Claude · ChatGPT · Cursor</span>
              </div>
              <div className="mt-2.5 space-y-1.5 rounded-lg border border-line bg-ink-0 px-3.5 py-3 text-[12.5px]">
                <div className="text-muted">“How did I sleep this week?”</div>
                <div className="text-paper">
                  Avg <span className="font-mono text-sleep">7h 58m</span> · Deep sleep up{" "}
                  <span className="font-mono text-good">14%</span> · Resting HR{" "}
                  <span className="font-mono text-hr">64 bpm</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-[12.5px] text-muted">
            <div className="rounded-xl border border-line bg-ink-1 px-4 py-3">
              <div className="font-semibold text-paper">Fitbit &amp; Pixel</div>
              <div className="mt-0.5 text-[12px] text-faint">Syncs automatically</div>
            </div>
            <div className="rounded-xl border border-line bg-ink-1 px-4 py-3">
              <div className="font-semibold text-paper">Apple Health</div>
              <div className="mt-0.5 text-[12px] text-faint">iPhone &amp; Apple Watch</div>
            </div>
            <div className="rounded-xl border border-line bg-ink-1 px-4 py-3">
              <div className="font-semibold text-paper">Your AI</div>
              <div className="mt-0.5 text-[12px] text-faint">Claude, ChatGPT, Cursor</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
