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
  { id: "day", label: "Day Inspector", short: "Day", icon: CalendarRange },
  { id: "trends", label: "Trends", short: "Trends", icon: TrendingUp },
  { id: "workouts", label: "Workouts", short: "Workouts", icon: Dumbbell },
  { id: "mcp", label: "Connect MCP", short: "MCP", icon: Plug },
  { id: "sources", label: "Sources", short: "Sources", icon: Rows3 },
];

function Wordmark() {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark className="h-7 w-7 shrink-0" />
      <span className="text-[18px] font-bold tracking-[-0.025em] text-paper">Health</span>
    </div>
  );
}

function SyncButton({
  sync,
  onSync,
  lastSyncAt,
  compact,
}: {
  sync: SyncState;
  onSync: () => void;
  lastSyncAt?: number | null;
  compact?: boolean;
}) {
  const busy = sync.status === "syncing";
  const icon =
    sync.status === "done" ? (
      <Check className="pop h-3.5 w-3.5 text-good" />
    ) : sync.status === "error" ? (
      <X className="pop h-3.5 w-3.5 text-bad" />
    ) : (
      <RefreshCw className={cx("h-3.5 w-3.5", busy && "animate-spin text-signal")} />
    );
  const label =
    sync.status === "syncing"
      ? "Syncing"
      : sync.status === "done"
        ? "Synced"
        : sync.status === "error"
          ? "Sync failed"
          : "Sync now";

  return (
    <button
      onClick={onSync}
      disabled={busy}
      title={sync.status === "error" ? sync.message : "Pull the last 30 days from your wearable"}
      aria-live="polite"
      className={cx(
        "group inline-flex items-center gap-2 rounded-lg border border-line bg-ink-1 text-[12px] font-medium text-paper transition-colors hover:border-line-strong hover:bg-ink-2 disabled:cursor-progress",
        compact ? "h-8 px-3" : "h-9 w-full justify-between px-3",
      )}
    >
      <span className="inline-flex items-center gap-2">
        {icon}
        <span>{label}</span>
      </span>
      {!compact && (
        <span className="font-mono text-[11px] text-faint tabular">{busy ? "…" : fmtRelative(lastSyncAt ?? null)}</span>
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
  const go = (e: React.MouseEvent<HTMLAnchorElement>, tab: NavTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (e.detail > 0) e.currentTarget.blur();
    props.onTab(tab);
  };

  return (
    <div className="min-h-dvh bg-ink-0 text-paper">
      {/* Pure black desktop rail with crisp 1px divider */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col border-r border-line bg-ink-0 px-4 pb-5 pt-6 lg:flex">
        <div className="px-2">
          <Wordmark />
          <div className="mt-1.5 font-mono text-[11px] text-faint">health.sharath.page</div>
        </div>

        <nav className="mt-9 flex-1 space-y-1" aria-label="Primary">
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
                  "relative flex h-10 items-center gap-3 rounded-lg pl-3.5 pr-3 text-[13.5px] font-medium transition-colors duration-150",
                  active ? "bg-ink-2 text-paper" : "text-muted hover:bg-ink-1 hover:text-paper",
                )}
              >
                {/* Left 3px detent bar glides cleanly without EVER covering label text during View Transitions */}
                {active && (
                  <span
                    aria-hidden
                    className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-signal"
                    style={{ viewTransitionName: "nav-indicator" }}
                  />
                )}
                <Icon className={cx("h-4 w-4 shrink-0", active ? "text-signal" : "text-faint")} />
                <span className="flex-1">{item.label}</span>
              </a>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-line pt-4">
          <SyncButton sync={props.sync} onSync={props.onSync} lastSyncAt={props.lastSyncAt} />

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex min-w-0 items-center gap-2.5">
              {props.user.avatarUrl ? (
                <img src={props.user.avatarUrl} alt="" className="h-7 w-7 rounded-full border border-line object-cover" />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-2 text-[11px] font-semibold text-paper">
                  {props.user.email[0]?.toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-medium text-paper">
                  {props.user.name || props.user.email.split("@")[0]}
                </div>
                <div className="truncate font-mono text-[10.5px] text-faint">{props.user.email}</div>
              </div>
            </div>
            <button
              onClick={props.onLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-2 text-faint transition-colors hover:bg-ink-2 hover:text-paper"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ink-0/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md lg:hidden">
        <Wordmark />
        <div className="flex items-center gap-2">
          <SyncButton sync={props.sync} onSync={props.onSync} compact />
          <button
            onClick={props.onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-ink-2 hover:text-paper"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main viewport */}
      <main className="lg:pl-[236px]">
        <div
          className="mx-auto max-w-[1100px] px-4 pb-28 pt-7 sm:px-8 lg:px-12 lg:pb-16 lg:pt-10"
          style={{ viewTransitionName: "page" }}
        >
          {props.children}
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink-0/95 px-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur-md lg:hidden"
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
                  "relative flex flex-col items-center gap-1 py-1.5 text-[10.5px] font-medium transition-colors",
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
                <Icon className={cx("h-[18px] w-[18px]", active && "text-signal")} strokeWidth={active ? 2.2 : 1.75} />
                <span>{item.short}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
