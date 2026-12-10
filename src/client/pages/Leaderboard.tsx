import { Eye, EyeOff, Flame } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { LeaderboardEntry, LeaderboardResponse } from "../../shared/types.ts";
import { LeaderboardSkeleton } from "../components/Skeletons.tsx";
import { Strip, StripCell } from "../components/Strip.tsx";
import { Button, EmptyNote, Figure, InlineError, LoadingBar, PageHeader, Segmented, cx } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { invalidateLeaderboard, loadLeaderboard, peekLeaderboard } from "../lib/cache.ts";
import { fmtDurationMins, fmtNumber } from "../lib/format.ts";

type CategoryKey = "steps" | "sleep" | "active" | "workouts";

type CategoryDef = {
  key: CategoryKey;
  label: string;
  color: string;
  unit: string;
  value: (e: LeaderboardEntry) => number;
  format: (e: LeaderboardEntry) => string;
  secondary: (e: LeaderboardEntry) => string;
};

const CATEGORIES: CategoryDef[] = [
  {
    key: "steps",
    label: "Steps",
    color: "var(--color-steps)",
    unit: "",
    value: (e) => e.stepsTotal,
    format: (e) => fmtNumber(e.stepsTotal),
    secondary: (e) =>
      [e.stepsAvg ? `${fmtNumber(e.stepsAvg)}/day` : null, e.streakDays > 0 ? `${e.streakDays}d streak` : null]
        .filter(Boolean)
        .join(" · "),
  },
  {
    key: "sleep",
    label: "Avg sleep",
    color: "var(--color-sleep)",
    unit: "",
    value: (e) => e.sleepAvgMin ?? 0,
    format: (e) => fmtDurationMins(e.sleepAvgMin),
    secondary: (e) => (e.daysActive > 0 ? `${e.daysActive} active days` : "No sleep logged"),
  },
  {
    key: "active",
    label: "Active min",
    color: "var(--color-zones)",
    unit: "min",
    value: (e) => e.activeMinutesTotal,
    format: (e) => fmtNumber(e.activeMinutesTotal),
    secondary: (e) =>
      [e.workoutsCount > 0 ? `${e.workoutsCount} ${e.workoutsCount === 1 ? "workout" : "workouts"}` : null, e.streakDays > 0 ? `${e.streakDays}d streak` : null]
        .filter(Boolean)
        .join(" · "),
  },
  {
    key: "workouts",
    label: "Workouts",
    color: "var(--color-hr)",
    unit: "",
    value: (e) => e.workoutsCount,
    format: (e) => `${e.workoutsCount}`,
    secondary: (e) => (e.activeMinutesTotal > 0 ? `${fmtNumber(e.activeMinutesTotal)} active min` : "No workouts logged"),
  },
];

const RANGES: Array<{ value: number; label: string }> = [
  { value: 1, label: "Today" },
  { value: 7, label: "7d" },
  { value: 30, label: "30d" },
];

let lastDays = 7;
export const rememberedLeaderboardDays = () => lastDays;

export function Leaderboard({
  version,
  onPrivacyChanged,
}: {
  version: number;
  onPrivacyChanged?: (visible: boolean) => void;
}) {
  const [days, setDays] = useState<number>(lastDays);
  const [catKey, setCatKey] = useState<CategoryKey>("steps");
  const [data, setData] = useState<LeaderboardResponse | null>(() => peekLeaderboard(lastDays) ?? null);
  const [pending, setPending] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const req = useRef(0);

  useEffect(() => {
    lastDays = days;
    const id = ++req.current;
    const cached = peekLeaderboard(days);
    if (cached) {
      setData(cached);
      setPending(false);
      return;
    }
    setPending(true);
    setError(null);
    loadLeaderboard(days)
      .then((res) => {
        if (id === req.current) setData(res);
      })
      .catch((err) => {
        if (id === req.current) setError(err instanceof Error ? err.message : "Could not load leaderboard");
      })
      .finally(() => {
        if (id === req.current) setPending(false);
      });
  }, [days, version, retry]);

  const toggleVisibility = async (nextVisible: boolean) => {
    setToggling(true);
    setError(null);
    try {
      await api.updatePrivacy(nextVisible);
      invalidateLeaderboard();
      onPrivacyChanged?.(nextVisible);
      const fresh = await loadLeaderboard(days);
      setData(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update sharing preference");
    } finally {
      setToggling(false);
    }
  };

  if (!data) {
    if (error) {
      return (
        <div className="mx-auto max-w-md space-y-4 py-16">
          <InlineError>{error}</InlineError>
          <Button onClick={() => setRetry((r) => r + 1)}>Try again</Button>
        </div>
      );
    }
    return <LeaderboardSkeleton />;
  }

  const cat = CATEGORIES.find((c) => c.key === catKey) ?? CATEGORIES[0]!;
  const ranked = [...data.entries].sort((a, b) => {
    const diff = cat.value(b) - cat.value(a);
    if (diff !== 0) return diff;
    return b.stepsTotal - a.stepsTotal;
  });

  const leader = ranked[0] ?? null;
  const maxVal = Math.max(1, leader ? cat.value(leader) : 1);
  const myIndex = ranked.findIndex((e) => e.isMe);
  const myEntry = myIndex >= 0 ? ranked[myIndex]! : null;

  return (
    <div className="space-y-10">
      <PageHeader
        title="Leaderboard"
        sub="Private to signed-in members · highlights only"
        aside={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={toggling}
              onClick={() => void toggleVisibility(!data.myVisible)}
              className={cx(
                "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[12.5px] font-medium transition-colors active:scale-[0.98] disabled:opacity-50",
                data.myVisible
                  ? "border-line-strong bg-ink-1 text-paper hover:bg-ink-2"
                  : "border-line bg-ink-0 text-muted hover:border-line-strong hover:text-paper",
              )}
              title={data.myVisible ? "Click to opt out and hide your highlights" : "Click to share your highlights with members"}
            >
              {data.myVisible ? (
                <>
                  <Eye className="h-3.5 w-3.5 text-good" />
                  <span>Sharing highlights</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5 text-faint" />
                  <span>Hidden (opt in)</span>
                </>
              )}
            </button>
            <Segmented
              ariaLabel="Timeframe"
              value={days}
              onChange={setDays}
              options={RANGES.map((r) => ({ value: r.value, label: r.label }))}
            />
          </div>
        }
      />

      {!data.myVisible && (
        <div className="rise-in flex flex-col gap-3 rounded-2xl border border-line-strong bg-ink-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-[13px] text-muted">
            <span className="font-medium text-paper">You’re opted out.</span> Your highlights are hidden from other members.
          </div>
          <Button size="sm" variant="primary" pending={toggling} onClick={() => void toggleVisibility(true)}>
            Join leaderboard
          </Button>
        </div>
      )}

      {/* Category tabs */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Leaderboard category">
        {CATEGORIES.map((c) => {
          const active = c.key === catKey;
          return (
            <button
              key={c.key}
              role="tab"
              aria-selected={active}
              onClick={() => setCatKey(c.key)}
              className={cx(
                "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border px-3 text-[12.5px] font-medium transition-colors duration-150 active:scale-[0.97]",
                active ? "border-paper/40 bg-ink-2 text-paper" : "border-line bg-ink-1 text-muted hover:border-line-strong hover:text-paper",
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
              {c.label}
            </button>
          );
        })}
      </div>

      <div className="-mt-6">
        <LoadingBar active={pending} />
        {error && (
          <div className="mt-3">
            <InlineError>{error}</InlineError>
          </div>
        )}
      </div>

      <div className="stale space-y-8" data-stale={pending}>
        <Strip cols={3}>
          <StripCell label="Leader" swatch={cat.color} foot={leader ? leader.displayName : "—"}>
            <Figure value={leader ? cat.format(leader) : "—"} unit={leader && cat.unit ? cat.unit : undefined} size="md" />
          </StripCell>
          <StripCell
            label="Your rank"
            foot={
              myEntry
                ? myEntry.streakDays > 0
                  ? `${myEntry.streakDays}d active streak`
                  : "Sharing highlights"
                : data.myVisible
                  ? "Sync your device to rank"
                  : "Opted out"
            }
          >
            <Figure value={myIndex >= 0 ? `#${myIndex + 1}` : "—"} unit={myIndex >= 0 ? `of ${ranked.length}` : undefined} size="md" />
          </StripCell>
          <StripCell label="Members sharing" foot={`of ${data.totalMembers} ${data.totalMembers === 1 ? "member" : "members"}`}>
            <Figure value={ranked.length} size="md" />
          </StripCell>
        </Strip>

        {ranked.length === 0 ? (
          <EmptyNote>No one is sharing highlights yet. Turn sharing on above to kick things off.</EmptyNote>
        ) : (
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-1">
            {ranked.map((entry, idx) => {
              const rank = idx + 1;
              const val = cat.value(entry);
              const pct = val > 0 ? Math.max(4, Math.round((val / maxVal) * 100)) : 0;
              const sub = cat.secondary(entry);
              return (
                <div
                  key={entry.userId}
                  className={cx(
                    "flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5",
                    entry.isMe && "bg-ink-2/55",
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <span
                      className={cx(
                        "w-7 shrink-0 font-mono text-[14px] font-semibold tabular",
                        rank === 1 ? "text-signal" : "text-faint",
                      )}
                    >
                      #{rank}
                    </span>

                    {entry.avatarUrl ? (
                      <img
                        src={entry.avatarUrl}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-full border border-line object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-ink-2 text-[13px] font-semibold text-paper">
                        {entry.displayName[0]?.toUpperCase() ?? "?"}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14.5px] font-semibold text-paper">{entry.displayName}</span>
                        {entry.isMe && (
                          <span className="rounded-md border border-line-strong bg-ink-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                            You
                          </span>
                        )}
                        {entry.streakDays >= 3 && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-warn">
                            <Flame className="h-3 w-3" />
                            {entry.streakDays}d
                          </span>
                        )}
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink-0">
                        <div
                          className="h-full rounded-full transition-[width] duration-300"
                          style={{ width: `${pct}%`, background: cat.color, opacity: rank === 1 ? 1 : 0.72 }}
                        />
                      </div>
                      {sub && <div className="mt-1.5 font-mono text-[11px] text-faint">{sub}</div>}
                    </div>
                  </div>

                  <div className="flex items-baseline justify-end gap-1.5 pl-11 sm:pl-0">
                    <span className="font-mono text-[22px] font-semibold tracking-[-0.03em] text-paper tabular">
                      {cat.format(entry)}
                    </span>
                    {cat.unit && <span className="font-mono text-[11.5px] text-faint">{cat.unit}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[12.5px] text-faint">
          Only highlights (steps, average sleep, active minutes, and workout counts) are shown to signed-in members — never detailed timelines or personal info. You can opt out anytime.
        </p>
      </div>
    </div>
  );
}
