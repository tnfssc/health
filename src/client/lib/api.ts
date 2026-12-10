import type {
  ApiKeySummary,
  BodyMeasurement,
  ConnectedSource,
  DailyMetric,
  DayDetailResponse,
  LeaderboardResponse,
  OAuthSessionSummary,
  OverviewResponse,
  SleepSession,
  UserProfile,
  Workout,
} from "../../shared/types.ts";

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(body.message || body.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const api = {
  me: () => jsonFetch<{ authenticated: boolean; user: UserProfile | null }>("/api/me"),
  logout: () => jsonFetch<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  overview: () => jsonFetch<OverviewResponse>("/api/overview"),
  day: (date: string) => jsonFetch<DayDetailResponse>(`/api/day/${encodeURIComponent(date)}`),
  trends: (days: number) =>
    jsonFetch<{ days: DailyMetric[]; sleepSessions: SleepSession[]; body: BodyMeasurement[] }>(
      `/api/trends?days=${days}`,
    ),
  workouts: () => jsonFetch<{ workouts: Workout[] }>("/api/workouts"),
  leaderboard: (days = 7) => jsonFetch<LeaderboardResponse>(`/api/leaderboard?days=${days}`),
  updatePrivacy: (leaderboardVisible: boolean) =>
    jsonFetch<{ leaderboardVisible: boolean }>("/api/me/privacy", {
      method: "PATCH",
      body: JSON.stringify({ leaderboardVisible }),
    }),
  sources: () => jsonFetch<{ sources: ConnectedSource[]; publicUrl: string }>("/api/sources"),
  sync: (days = 30, intradayDays = 7) =>
    jsonFetch<{ ok: boolean; results: Array<{ provider: string; ok: boolean; error?: string }> }>(
      "/api/sync",
      { method: "POST", body: JSON.stringify({ days, intradayDays }) },
    ),
  disconnectSource: (provider: string) =>
    jsonFetch<{ ok: boolean }>(`/api/sources/${encodeURIComponent(provider)}`, { method: "DELETE" }),
  createAppleToken: () =>
    jsonFetch<{ token: string; webhookUrl: string }>("/api/sources/apple-health/token", {
      method: "POST",
    }),
  evalMcp: (command: string) =>
    jsonFetch<{ output: string }>("/api/mcp/eval", {
      method: "POST",
      body: JSON.stringify({ command }),
    }),
  mcpCredentials: () =>
    jsonFetch<{
      mcpUrl: string;
      apiKeys: ApiKeySummary[];
      oauthSessions: OAuthSessionSummary[];
    }>("/api/mcp/credentials"),
  createApiKey: (name: string) =>
    jsonFetch<{ id: string; name: string; prefix: string; key: string; createdAt: number }>(
      "/api/mcp/keys",
      { method: "POST", body: JSON.stringify({ name }) },
    ),
  deleteApiKey: (id: string) =>
    jsonFetch<{ ok: boolean }>(`/api/mcp/keys/${encodeURIComponent(id)}`, { method: "DELETE" }),
  revokeOAuthClient: (clientId: string) =>
    jsonFetch<{ ok: boolean }>(`/api/mcp/oauth/${encodeURIComponent(clientId)}`, {
      method: "DELETE",
    }),
  wipeData: () => jsonFetch<{ ok: boolean }>("/api/account/wipe", { method: "POST" }),
};
