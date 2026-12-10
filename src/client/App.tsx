import { useCallback, useEffect, useRef, useState } from "react";
import type { OverviewResponse, UserProfile } from "../shared/types.ts";
import { Shell, type SyncState } from "./components/Shell.tsx";
import { BootSkeleton } from "./components/Skeletons.tsx";
import { Button, InlineError } from "./components/ui.tsx";
import { api } from "./lib/api.ts";
import { invalidateAll, loadDay, loadLeaderboard, loadTrends, loadWorkouts, within } from "./lib/cache.ts";
import { type NavTab, type Route, readRoute, routeHref, sameRoute } from "./lib/router.ts";
import { withViewTransition } from "./lib/transitions.ts";
import { ConnectMcp } from "./pages/ConnectMcp.tsx";
import { DayInspector } from "./pages/DayInspector.tsx";
import { Landing } from "./pages/Landing.tsx";
import { Leaderboard, rememberedLeaderboardDays } from "./pages/Leaderboard.tsx";
import { Overview } from "./pages/Overview.tsx";
import { Sources } from "./pages/Sources.tsx";
import { rememberedRange, Trends } from "./pages/Trends.tsx";
import { Workouts } from "./pages/Workouts.tsx";

const AUTH_HINT = "health:authed";

// Read one-shot query params (auth errors, OAuth callback results) before we tidy the URL.
const initialParams = new URLSearchParams(window.location.search);
const initialRoute = readRoute();
const boot = {
  authError: initialParams.get("auth_error"),
  rejectedEmail: initialParams.get("email"),
  sourceError: initialParams.get("error"),
  connected: initialParams.get("connected"),
};
if (window.location.search || window.location.pathname !== "/") {
  window.history.replaceState(null, "", `/${routeHref(initialRoute)}`);
}

function readAuthHint(): boolean {
  try {
    return localStorage.getItem(AUTH_HINT) === "1";
  } catch {
    return false;
  }
}
function writeAuthHint(v: boolean) {
  try {
    if (v) localStorage.setItem(AUTH_HINT, "1");
    else localStorage.removeItem(AUTH_HINT);
  } catch {
    /* private mode */
  }
}

export function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>(initialRoute);
  const [sync, setSync] = useState<SyncState>({ status: "idle" });
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(
    boot.connected === "google_health" ? "Google Health connected — your first sync is on its way." : null,
  );
  const lastDay = useRef<string | undefined>(initialRoute.date);
  const syncReset = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const ov = await api.overview();
      setOverview(ov);
      setOverviewError(null);
      return ov;
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : "Could not load your data");
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then(async (res) => {
        if (cancelled) return;
        if (res.authenticated && res.user) {
          setUser(res.user);
          writeAuthHint(true);
          await loadOverview();
        } else {
          writeAuthHint(false);
        }
      })
      .catch(() => writeAuthHint(false))
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadOverview]);

  // Back/forward
  useEffect(() => {
    const onPop = () => {
      const next = readRoute();
      if (next.date) lastDay.current = next.date;
      withViewTransition(() => setRoute(next), { kind: "page" });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const go = useCallback(
    async (next: Route) => {
      if (sameRoute(next, route)) return;
      // Warm the destination briefly so the transition lands on real content, not a skeleton.
      if (next.tab === "day") await within(loadDay(next.date ?? "latest"), 320);
      else if (next.tab === "trends") await within(loadTrends(rememberedRange()), 320);
      else if (next.tab === "workouts") await within(loadWorkouts(), 320);
      else if (next.tab === "leaderboard") await within(loadLeaderboard(rememberedLeaderboardDays()), 320);
      if (next.date) lastDay.current = next.date;
      window.history.pushState(null, "", routeHref(next));
      withViewTransition(
        () => {
          setRoute(next);
          window.scrollTo({ top: 0 });
        },
        { kind: "page" },
      );
    },
    [route],
  );

  const onTab = (tab: NavTab) => {
    if (tab === "day") void go({ tab, date: lastDay.current });
    else void go({ tab });
  };

  const onInspectDate = (date: string) => void go({ tab: "day", date });

  // Stepping within the Day Inspector: replace history, let the inspector own the (directional) transition.
  const onSelectDate = (date: string) => {
    lastDay.current = date;
    const next: Route = { tab: "day", date };
    window.history.replaceState(null, "", routeHref(next));
    setRoute(next);
  };

  const refreshAll = useCallback(async () => {
    invalidateAll();
    await loadOverview();
    setVersion((v) => v + 1);
  }, [loadOverview]);

  const handleSync = async () => {
    if (syncReset.current) clearTimeout(syncReset.current);
    setSync({ status: "syncing" });
    try {
      const res = await api.sync(30, 7);
      const failed = res.results.find((r) => !r.ok);
      await refreshAll();
      setSync(failed ? { status: "error", message: failed.error ?? `${failed.provider} failed` } : { status: "done" });
    } catch (err) {
      setSync({ status: "error", message: err instanceof Error ? err.message : "Sync failed" });
    } finally {
      syncReset.current = setTimeout(() => setSync({ status: "idle" }), 2600);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      writeAuthHint(false);
      invalidateAll();
      setUser(null);
      setOverview(null);
    }
  };

  if (booting) return <BootSkeleton authedHint={readAuthHint()} />;

  if (!user) return <Landing authError={boot.authError} rejectedEmail={boot.rejectedEmail} />;

  const googleSource = overview?.sources.find((s) => s.provider === "google_health");
  const selectedDate = route.date ?? overview?.latestDate ?? "latest";

  return (
    <Shell
      tab={route.tab}
      onTab={onTab}
      user={user}
      sync={sync}
      lastSyncAt={googleSource?.lastSyncAt ?? null}
      onSync={handleSync}
      onLogout={handleLogout}
    >
      {notice && (
        <div className="rise-in mb-8 flex items-center justify-between gap-3 rounded-full border border-line-strong bg-ink-1 py-1.5 pl-4 pr-1.5 text-[13px]">
          <span className="flex items-center gap-2.5">
            <span className="h-1.5 w-1.5 rounded-full bg-signal" />
            {notice}
          </span>
          <Button size="sm" variant="quiet" onClick={() => setNotice(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {!overview ? (
        <div className="mx-auto max-w-md space-y-4 py-16">
          <InlineError>{overviewError ?? "Could not load your data."}</InlineError>
          <Button onClick={() => void loadOverview()}>Try again</Button>
        </div>
      ) : (
        <>
          {route.tab === "overview" && <Overview data={overview} onNavigate={onTab} onInspectDate={onInspectDate} />}
          {route.tab === "day" && <DayInspector selectedDate={selectedDate} onSelectDate={onSelectDate} version={version} />}
          {route.tab === "trends" && <Trends onInspectDate={onInspectDate} version={version} />}
          {route.tab === "workouts" && <Workouts onInspectDate={onInspectDate} version={version} />}
          {route.tab === "leaderboard" && (
            <Leaderboard
              version={version}
              onPrivacyChanged={(visible) => setUser((u) => (u ? { ...u, leaderboardVisible: visible } : u))}
            />
          )}
          {route.tab === "mcp" && <ConnectMcp />}
          {route.tab === "sources" && (
            <Sources
              onDataChanged={refreshAll}
              initialError={boot.sourceError}
              leaderboardVisible={user.leaderboardVisible}
              onPrivacyChanged={(visible) => setUser((u) => (u ? { ...u, leaderboardVisible: visible } : u))}
            />
          )}
        </>
      )}
    </Shell>
  );
}
