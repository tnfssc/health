import { Activity, CalendarRange, Check, Dumbbell, LogOut, Plug, RefreshCw, Rows3, TrendingUp, X } from "lucide-react";
import type { ReactNode } from "react";
import type { UserProfile } from "../../shared/types.ts";
import { fmtRelative } from "../lib/format.ts";
import { type NavTab, routeHref } from "../lib/router.ts";
import { BrandMark } from "./BrandMark.tsx";
import { cx } from "./ui.tsx";

export type { NavTab };

export type SyncState = { status: "idle" | "syncing" | "done" | "error"; message?: string };

const NAV_ITEMS: Array<{ id: NavTab; label: string; short: string; icon: typeof Activity }> = [
  { id: "overview", label: "Today", short: "Today", icon: Activity },
  { id: "day", label: "What happened", short: "Day", icon: CalendarRange },
  { id: "trends", label: "Trends", short: "Trends", icon: TrendingUp },
  { id: "workouts", label: "Workouts", short: "Workouts", icon: Dumbbell },
  { id: "mcp", label: "Connect MCP", short: "MCP", icon: Plug },
  { id: "sources", label: "Sources", short: "Sources", icon: Rows3 },
];

function Wordmark() {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark className="h-7 w-7" />
      <div className="leading-none">
        <div className="font-serif text-[21px] leading-none tracking-[-0.01em] text-paper">Health</div>
      </div>
    </div>
  );
}

function SyncButton({ sync, onSync, lastSyncAt, compact }: { sync: SyncState; onSync: () => void; lastSyncAt?: number | null; compact?: boolean }) {
  const busy = sync.status === "syncing";
  const icon =
    sync.status === "done" ? (
      <Check className="pop h-3.5 w-3.5 text-signal" />
    ) : sync.status === "error" ? (
      <X className="pop h-3.5 w-3.5 text-bad" />
    ) : (
      <RefreshCw className={cx("h-3.5 w-3.5", busy && "animate-spin text-signal")} />
    );
  const label =
    sync.status === "syncing" ? "Syncing" : sync.status === "done" ? "Synced" : sync.status === "error" ? "Sync failed" : "Sync now";
  return (
    <button
      onClick={onSync}
      disabled={busy}
      title={sync.status === "error" ? sync.message : "Pull the last 30 days from your wearable"}
      aria-live="polite"
      className={cx(
        "group inline-flex items-center gap-2 rounded-full border border-line text-[12px] text-paper transition-colors hover:border-line-strong hover:bg-white/[0.03] disabled:cursor-progress",
        compact ? "h-9 px-3" : "h-9 w-full justify-between pl-3.5 pr-3",
      )}
    >
      <span className="inline-flex items-center gap-2">
        {icon}
        <span>{label}</span>
      </span>
      {!compact && (
        <span className="font-mono text-[10.5px] text-faint tabular">{busy ? "…" : fmtRelative(lastSyncAt ?? null)}</span>
      )}
    </button>
  );
}

export function Shell(props: {
  tab: NavTab;
  onTab: (tab: NavTab) => void;
  user: UserProfile;
  sync: SyncState;
  lastSyncAt?: number | null;
  onSync: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const go = (e: React.MouseEvent, tab: NavTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    props.onTab(tab);
  };

  return (
    <div className="min-h-dvh bg-ink-0 text-paper">
      {/* Desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col border-r border-line px-4 pb-5 pt-6 lg:flex">
        <div className="px-2">
          <Wordmark />
          <div className="mt-2 font-mono text-[10.5px] text-faint">health.sharath.page</div>
        </div>

        <nav className="mt-10 flex-1 space-y-0.5" aria-label="Primary">
          {NAV_ITEMS.map((item, i) => {
            const active = props.tab === item.id;
            return (
              <a
                key={item.id}
                href={routeHref({ tab: item.id })}
                onClick={(e) => go(e, item.id)}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-[13px] transition-colors duration-150",
                  active ? "text-paper" : "text-muted hover:bg-white/[0.025] hover:text-paper",
                )}
              >
                {active && (
                  <span
                    aria-hidden
                    className="absolute inset-0 rounded-[10px] border border-line-strong bg-ink-2"
                    style={{ viewTransitionName: "nav-indicator" }}
                  />
                )}
                <span className="relative font-mono text-[10px] tabular text-faint">{String(i + 1).padStart(2, "0")}</span>
                <span className="relative">{item.label}</span>
                {active && <span className="relative ml-auto h-1.5 w-1.5 rounded-full bg-signal" aria-hidden />}
              </a>
            );
          })}
        </nav>

        <div className="space-y-4">
          <SyncButton sync={props.sync} onSync={props.onSync} lastSyncAt={props.lastSyncAt} />
          <div className="flex items-center justify-between gap-2 border-t border-line px-1 pt-4">
            <div className="flex min-w-0 items-center gap-2.5">
              {props.user.avatarUrl ? (
                <img src={props.user.avatarUrl} alt="" className="h-7 w-7 rounded-full grayscale-[0.3]" referrerPolicy="no-referrer" />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-3 font-mono text-[11px] text-muted">
                  {props.user.email[0]?.toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-[12px] text-paper">{props.user.name || props.user.email.split("@")[0]}</div>
                <div className="truncate font-mono text-[10px] text-faint">{props.user.email}</div>
              </div>
            </div>
            <button
              onClick={props.onLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-full p-2 text-faint transition-colors hover:bg-white/[0.05] hover:text-paper"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ink-0/85 px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-xl lg:hidden">
        <Wordmark />
        <div className="flex items-center gap-1">
          <SyncButton sync={props.sync} onSync={props.onSync} compact />
          <button
            onClick={props.onLogout}
            aria-label="Sign out"
            className="flex h-9 w-9 items-center justify-center rounded-full text-faint hover:text-paper"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="pb-[calc(84px+env(safe-area-inset-bottom))] lg:pb-16 lg:pl-[232px]">
        <div className="mx-auto max-w-[1120px] px-4 pt-7 sm:px-8 lg:px-12 lg:pt-12" style={{ viewTransitionName: "page" }}>
          {props.children}
        </div>
      </main>

      {/* Mobile thumb bar */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink-0/90 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl lg:hidden"
      >
        <div className="grid grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = props.tab === item.id;
            return (
              <a
                key={item.id}
                href={routeHref({ tab: item.id })}
                onClick={(e) => go(e, item.id)}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "relative flex h-[52px] flex-col items-center justify-center gap-1 text-[10px] tracking-[0.01em] transition-colors active:scale-95",
                  active ? "text-paper" : "text-faint",
                )}
              >
                {active && (
                  <span
                    aria-hidden
                    className="absolute top-0 h-[2px] w-6 rounded-full bg-signal"
                    style={{ viewTransitionName: "nav-indicator-m" }}
                  />
                )}
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2 : 1.6} />
                {item.short}
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
