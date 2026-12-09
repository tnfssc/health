import { useCallback, useEffect, useState } from "react";
import type { OverviewResponse, UserProfile } from "../shared/types.ts";
import { type NavTab, Shell } from "./components/Shell.tsx";
import { api } from "./lib/api.ts";
import { ConnectMcp } from "./pages/ConnectMcp.tsx";
import { DayInspector } from "./pages/DayInspector.tsx";
import { Landing } from "./pages/Landing.tsx";
import { Overview } from "./pages/Overview.tsx";
import { Sources } from "./pages/Sources.tsx";
import { Trends } from "./pages/Trends.tsx";
import { Workouts } from "./pages/Workouts.tsx";

export function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [tab, setTab] = useState<NavTab>("overview");
  const [selectedDate, setSelectedDate] = useState<string>("latest");
  const [syncing, setSyncing] = useState(false);

  const params = new URLSearchParams(window.location.search);
  const authError = params.get("auth_error");
  const rejectedEmail = params.get("email");

  const loadOverview = useCallback(async () => {
    const ov = await api.overview();
    setOverview(ov);
    if (ov.latestDate && selectedDate === "latest") {
      setSelectedDate(ov.latestDate);
    }
  }, [selectedDate]);

  useEffect(() => {
    api
      .me()
      .then(async (res) => {
        if (res.authenticated && res.user) {
          setUser(res.user);
          await loadOverview();
        }
      })
      .finally(() => setLoading(false));
  }, [loadOverview]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await api.sync(30, 7);
      await loadOverview();
    } finally {
      setSyncing(false);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setOverview(null);
  };

  const handleInspectDate = (date: string) => {
    setSelectedDate(date);
    setTab("day");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090b10] flex items-center justify-center text-sm text-zinc-500">
        Loading Health...
      </div>
    );
  }

  if (!user || !overview) {
    return <Landing authError={authError} rejectedEmail={rejectedEmail} />;
  }

  return (
    <Shell
      tab={tab}
      onTab={setTab}
      user={user}
      syncing={syncing}
      onSync={handleSync}
      onLogout={handleLogout}
    >
      {tab === "overview" && (
        <Overview data={overview} onNavigate={setTab} onInspectDate={handleInspectDate} />
      )}
      {tab === "day" && (
        <DayInspector selectedDate={selectedDate} onSelectDate={setSelectedDate} />
      )}
      {tab === "trends" && <Trends onInspectDate={handleInspectDate} />}
      {tab === "workouts" && <Workouts onInspectDate={handleInspectDate} />}
      {tab === "mcp" && <ConnectMcp />}
      {tab === "sources" && <Sources onDataChanged={loadOverview} />}
    </Shell>
  );
}
