import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "../components/BrandMark.tsx";

// A fixed, illustrative night — four lanes, drawn like the real hypnogram.
const NIGHT: Array<[number, number, 0 | 1 | 2 | 3]> = [
  [0, 3, 0], [3, 10, 2], [10, 22, 3], [22, 30, 2], [30, 35, 1], [35, 37, 0], [37, 46, 2], [46, 55, 3],
  [55, 62, 2], [62, 70, 1], [70, 72, 0], [72, 80, 2], [80, 85, 3], [85, 90, 2], [90, 97, 1], [97, 100, 0],
];
const LANE = ["var(--color-awake)", "var(--color-rem)", "var(--color-light)", "var(--color-deep)"];

function NightGlyph() {
  const W = 600;
  const laneH = 18;
  const gap = 6;
  const y = (r: number) => r * (laneH + gap);
  const trace = NIGHT.map(([s, e, r], i) => `${i ? "L" : "M"}${(s / 100) * W},${y(r) + laneH / 2}H${(e / 100) * W}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${4 * laneH + 3 * gap}`} className="h-auto w-full" aria-hidden>
      {[0, 1, 2, 3].map((r) => (
        <rect key={r} x={0} y={y(r)} width={W} height={laneH} rx={4} fill="rgb(236 232 223 / 0.025)" />
      ))}
      <path d={trace} fill="none" stroke="rgb(236 232 223 / 0.2)" strokeWidth={1} />
      {NIGHT.map(([s, e, r], i) => (
        <rect
          key={i}
          x={(s / 100) * W}
          y={y(r) + 3}
          width={Math.max(2, ((e - s) / 100) * W - 1.5)}
          height={laneH - 6}
          rx={2.5}
          fill={LANE[r]}
          opacity={0.9}
          style={{ animation: `rise-in 500ms ${120 + i * 45}ms both var(--ease-out-soft)` }}
        />
      ))}
    </svg>
  );
}

export function Landing({ authError, rejectedEmail }: { authError: string | null; rejectedEmail: string | null }) {
  return (
    <div className="flex min-h-dvh flex-col bg-ink-0 text-paper">
      <header className="mx-auto flex w-full max-w-[1120px] items-center justify-between px-5 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-10">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7" />
          <span className="font-serif text-[21px]">Health</span>
        </div>
        <span className="eyebrow">Invite only</span>
      </header>

      <main className="mx-auto grid w-full max-w-[1120px] flex-1 items-center gap-14 px-5 py-14 sm:px-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
        <div className="rise-in">
          <div className="eyebrow">A personal biometric instrument</div>
          <h1 className="mt-5 font-serif text-[54px] leading-[0.92] tracking-[-0.015em] sm:text-[76px]">
            Read your body <span className="italic text-muted">like a log file.</span>
          </h1>
          <p className="mt-7 max-w-md text-[15px] leading-relaxed text-muted">
            Minute-level sleep architecture, intraday heart rate, HRV and long-run trends from your wearable — plus one
            read-only MCP tool so Claude, ChatGPT or Cursor can read them too.
          </p>

          <div className="mt-9 max-w-sm space-y-4">
            {authError && (
              <div className="rise-in rounded-xl border border-[rgb(224_99_79/0.3)] bg-[rgb(224_99_79/0.06)] px-4 py-3 text-[13px] leading-relaxed text-[#f0b3a8]">
                {authError === "not_invited" ? (
                  <>
                    <span className="text-paper">No invite found</span>
                    {rejectedEmail ? (
                      <>
                        {" "}
                        for <span className="font-mono text-[12px] text-paper">{rejectedEmail}</span>
                      </>
                    ) : null}
                    . Accounts are created by the admin before first sign-in.
                  </>
                ) : (
                  <>
                    Sign-in couldn’t be completed (<span className="font-mono text-[12px]">{authError}</span>). Please try again.
                  </>
                )}
              </div>
            )}

            <a
              href="/auth/google/start"
              className="group flex h-12 items-center justify-between rounded-full bg-paper pl-5 pr-2 text-[14px] font-medium text-ink-0 transition-[transform,background-color] hover:bg-white active:scale-[0.98]"
            >
              <span className="flex items-center gap-3">
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                  <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z" />
                  <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
                Sign in with Google
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-0 text-paper transition-transform group-hover:translate-x-0.5">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </a>
            <p className="font-mono text-[11px] text-faint">openid + email only. Health data access is a separate, later step.</p>
          </div>
        </div>

        <figure className="panel rise-in p-5 sm:p-7" style={{ animationDelay: "120ms" }}>
          <div className="flex items-baseline justify-between">
            <span className="eyebrow">Sample night · illustrative</span>
            <span className="font-mono text-[11px] text-faint">23:41 → 07:08</span>
          </div>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="tabular text-[44px] font-light leading-none tracking-[-0.035em]">7h 12m</span>
            <span className="font-mono text-[11px] text-faint">94% efficient</span>
          </div>
          <div className="mt-6">
            <NightGlyph />
          </div>
          <figcaption className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5 font-mono text-[10.5px] text-faint">
            <div>
              <div className="tabular text-[15px] text-paper">1</div>tool · <span className="text-muted">health</span>
            </div>
            <div>
              <div className="tabular text-[15px] text-paper">0</div>writes, ever
            </div>
            <div>
              <div className="tabular text-[15px] text-paper">1-click</div>data wipe
            </div>
          </figcaption>
        </figure>
      </main>

      <footer className="mx-auto w-full max-w-[1120px] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] font-mono text-[10.5px] text-faint sm:px-10">
        Cloudflare Workers + D1 · encrypted tokens · health.sharath.page
      </footer>
    </div>
  );
}
