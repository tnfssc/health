import { Activity, Lock, ShieldCheck, Sparkles, Terminal } from "lucide-react";

export function Landing({ authError, rejectedEmail }: { authError: string | null; rejectedEmail: string | null }) {
  return (
    <div className="min-h-screen bg-[#090b10] text-zinc-100 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle radial glow */}
      <div
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[48rem] h-[28rem] rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(16,185,129,0.5) 0%, rgba(56,189,248,0.18) 50%, transparent 75%)" }}
      />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Activity className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">Health</h1>
              <p className="text-xs font-mono text-zinc-500">health.sharath.page</p>
            </div>
          </div>

          <div className="card-surface card-glow-emerald rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                <Lock className="w-3 h-3" /> Invite-only private beta
              </span>
              <h2 className="text-2xl font-semibold tracking-tight text-white">
                Your wearable data, deeply explorable &amp; MCP-native.
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Explore sleep stages, intraday heart rate, HRV, workouts, and long-term trends — and connect one clean CLI-style MCP server to Claude, ChatGPT, or Cursor.
              </p>
            </div>

            {authError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-3 text-xs text-rose-200 leading-relaxed">
                {authError === "not_invited" ? (
                  <>
                    <strong className="font-semibold text-rose-100">No invite found</strong>
                    {rejectedEmail ? ` for ${rejectedEmail}` : ""}. Accounts are pre-created by the admin before sign-in.
                  </>
                ) : (
                  <>Sign-in could not be completed ({authError}). Please try again.</>
                )}
              </div>
            )}

            <a
              href="/auth/google/start"
              className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white text-zinc-950 font-semibold text-sm hover:bg-zinc-200 transition shadow-lg"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
                <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"/>
                <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"/>
                <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
              </svg>
              Sign in with Google
            </a>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] text-[11px] text-zinc-400">
              <div className="flex flex-col gap-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Day Timeline</span>
              </div>
              <div className="flex flex-col gap-1">
                <Terminal className="w-3.5 h-3.5 text-sky-400" />
                <span>1-Tool MCP</span>
              </div>
              <div className="flex flex-col gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                <span>Read-only</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-5 text-center text-[11px] text-zinc-600">
        Powered by Cloudflare Workers &amp; D1 · Encrypted tokens · 1-click data wipe
      </footer>
    </div>
  );
}
