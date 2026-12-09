import { ArrowRight } from "lucide-react";
import { BrandMark } from "../components/BrandMark.tsx";

// Illustrative 24-hour circadian split bar (proportional sleep stages + daylight activity + workout)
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
  { w: 19, color: "#9ac7ad", label: "Evening recovery" },
];

export function Landing({ authError, rejectedEmail }: { authError: string | null; rejectedEmail: string | null }) {
  return (
    <div className="grid min-h-dvh bg-ink-0 text-paper lg:grid-cols-[440px_1fr]">
      {/* Left committed slate-navy panel — sign-in and product promise */}
      <div className="flex flex-col justify-between bg-rail px-7 pb-8 pt-[max(2rem,env(safe-area-inset-top))] text-rail-ink sm:px-12 lg:py-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8" />
            <span className="text-[19px] font-bold tracking-[-0.025em]">Health</span>
          </div>
          <span className="rounded-md border border-rail-line bg-rail-2 px-2.5 py-1 font-mono text-[11px] text-rail-muted">
            Invite only
          </span>
        </div>

        <div className="my-12 space-y-6 lg:my-0">
          <h1 className="text-[36px] font-bold leading-[1.06] tracking-[-0.03em] text-rail-ink sm:text-[42px]">
            Your wearable data, clear at a glance.
          </h1>
          <p className="max-w-sm text-[15px] leading-relaxed text-rail-muted">
            Scrub minute-level sleep stages, 24-hour heart rate timelines, HRV trends, and workouts — and give Claude,
            ChatGPT, or Cursor one clean read-only MCP tool.
          </p>

          <div className="space-y-3 pt-2">
            {authError && (
              <div className="rise-in rounded-xl border border-[#f87171]/35 bg-[#f87171]/10 px-4 py-3 text-[13px] leading-relaxed text-[#fecaca]">
                {authError === "not_invited" ? (
                  <>
                    <strong className="font-semibold text-white">No invite found</strong>
                    {rejectedEmail ? (
                      <>
                        {" "}
                        for <span className="font-mono text-[12px] text-white">{rejectedEmail}</span>
                      </>
                    ) : null}
                    . Accounts are pre-created by the admin before first sign-in.
                  </>
                ) : (
                  <>
                    Sign-in could not be completed (<span className="font-mono text-[12px]">{authError}</span>). Please
                    try again.
                  </>
                )}
              </div>
            )}

            <a
              href="/auth/google/start"
              className="group flex h-12 w-full items-center justify-between rounded-xl bg-ink-0 px-4 text-[14px] font-semibold text-paper transition-colors hover:bg-white active:scale-[0.99]"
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
              <ArrowRight className="h-4 w-4 text-rail transition-transform group-hover:translate-x-0.5" />
            </a>

            <p className="font-mono text-[11px] text-rail-muted">
              Sign-in checks your email only. Connecting Google Health happens separately inside Sources.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-rail-line pt-5 font-mono text-[11px] text-rail-muted">
          <span>health.sharath.page</span>
          <span>Read-only · 1-click wipe</span>
        </div>
      </div>

      {/* Right sunlit chalk canvas — specimen of the real daylight workspace */}
      <div className="flex items-center justify-center px-5 py-12 sm:px-10 lg:px-16">
        <div className="w-full max-w-[600px] space-y-5">
          <div className="panel overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-line px-6 py-4">
              <span className="text-[15px] font-semibold tracking-[-0.015em] text-paper">Sample day overview</span>
              <span className="font-mono text-[12px] text-faint">Illustrative · 00:00 — 24:00</span>
            </div>

            {/* 3 crisp KPI cells */}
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

            {/* Proportional 24-hour Circadian Split Bar */}
            <div className="space-y-3 px-6 py-5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-paper">24-hour circadian split</span>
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

            {/* Single-tool MCP preview strip */}
            <div className="border-t border-line bg-ink-2/60 px-6 py-4">
              <div className="flex items-center justify-between text-[12px] text-muted">
                <span className="font-medium text-paper">Single-tool MCP</span>
                <span className="font-mono text-[11px]">POST /mcp · OAuth 2.1 + PKCE</span>
              </div>
              <div className="mt-2 rounded-lg bg-rail px-3.5 py-2.5 font-mono text-[12px] text-rail-ink">
                <span className="text-signal">health</span>{" "}
                <span className="text-rail-muted">today | day 2026-12-09 | sleep --stages | trends hrv --days 30</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-[12.5px] text-muted">
            <div className="rounded-xl border border-line bg-ink-1 px-4 py-3">
              <div className="font-semibold text-paper">Google Health</div>
              <div className="mt-0.5 text-[12px] text-faint">Fitbit, Pixel Watch, auto-sync</div>
            </div>
            <div className="rounded-xl border border-line bg-ink-1 px-4 py-3">
              <div className="font-semibold text-paper">Apple Health</div>
              <div className="mt-0.5 text-[12px] text-faint">Private webhook ingest</div>
            </div>
            <div className="rounded-xl border border-line bg-ink-1 px-4 py-3">
              <div className="font-semibold text-paper">Any AI Client</div>
              <div className="mt-0.5 text-[12px] text-faint">Claude, ChatGPT, Cursor</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
