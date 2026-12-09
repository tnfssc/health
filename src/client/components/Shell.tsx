import {
  Activity,
  CalendarSearch,
  Dumbbell,
  Link2,
  LogOut,
  PlugZap,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import type { ReactNode } from "react";
import type { UserProfile } from "../../shared/types.ts";

export type NavTab = "overview" | "day" | "trends" | "workouts" | "mcp" | "sources";

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: typeof Activity }> = [
  { id: "overview", label: "Overview", shortLabel: "Today", icon: Activity },
  { id: "day", label: "Day Inspector", shortLabel: "Inspect", icon: CalendarSearch },
  { id: "trends", label: "Trends", shortLabel: "Trends", icon: TrendingUp },
  { id: "workouts", label: "Workouts", shortLabel: "Workouts", icon: Dumbbell },
  { id: "mcp", label: "Connect MCP", shortLabel: "MCP", icon: PlugZap },
  { id: "sources", label: "Sources", shortLabel: "Sources", icon: Link2 },
];

export function Shell(props: {
  tab: NavTab;
  onTab: (tab: NavTab) => void;
  user: UserProfile;
  syncing: boolean;
  onSync: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#090b10] text-zinc-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-white/[0.07] bg-[#0b0e15]/95 backdrop-blur-xl px-4 py-6">
        <div className="flex items-center gap-3 px-2 mb-8">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <Activity className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="font-semibold tracking-tight text-white leading-tight">Health</div>
            <div className="text-[11px] text-zinc-500 font-mono">health.sharath.page</div>
          </div>
        </div>

        <nav className="space-y-1 flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = props.tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => props.onTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 pt-4 border-t border-white/[0.07]">
          <button
            onClick={props.onSync}
            disabled={props.syncing}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.09] text-zinc-200 border border-white/[0.08] transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${props.syncing ? "animate-spin text-emerald-400" : ""}`} />
            {props.syncing ? "Syncing..." : "Sync Wearable Now"}
          </button>

          <div className="flex items-center justify-between px-2 py-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {props.user.avatarUrl ? (
                <img
                  src={props.user.avatarUrl}
                  alt=""
                  className="w-7 h-7 rounded-full border border-white/10"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center text-xs text-zinc-300">
                  {props.user.email[0]?.toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-200 truncate">
                  {props.user.name || props.user.email.split("@")[0]}
                </div>
                <div className="text-[11px] text-zinc-500 truncate">{props.user.email}</div>
              </div>
            </div>
            <button
              onClick={props.onLogout}
              title="Sign out"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[#090b10]/90 backdrop-blur-xl border-b border-white/[0.07]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="font-semibold text-sm tracking-tight">Health</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={props.onSync}
            disabled={props.syncing}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs bg-white/[0.05] text-zinc-200 border border-white/[0.08]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${props.syncing ? "animate-spin text-emerald-400" : ""}`} />
            Sync
          </button>
          <button
            onClick={props.onLogout}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">{props.children}</div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0b0e15]/95 backdrop-blur-xl border-t border-white/[0.08] px-1 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-6 gap-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = props.tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => props.onTab(item.id)}
                className={`flex flex-col items-center gap-1 py-1.5 rounded-lg text-[10px] font-medium transition ${
                  active ? "text-emerald-400" : "text-zinc-500"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.shortLabel}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
