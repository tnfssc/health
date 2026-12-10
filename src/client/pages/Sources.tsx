import { ArrowUpRight, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ConnectedSource } from "../../shared/types.ts";
import { SourcesSkeleton } from "../components/Skeletons.tsx";
import { Button, CopyButton, InlineError, PageHeader, Section, cx } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { invalidateLeaderboard } from "../lib/cache.ts";
import { fmtRelative } from "../lib/format.ts";
import { useArm, useCopy } from "../lib/hooks.ts";

const SOURCE_ERRORS: Record<string, string> = {
  expired: "The connection timed out. Please try again.",
  missing_params: "Connection didn’t finish. Please try again.",
  no_refresh_token: "Please remove Health from your Google account’s third-party access, then reconnect.",
  access_denied: "Permission was declined on Google’s sign-in screen.",
};

function StatusDot({ state }: { state: "on" | "off" | "warn" }) {
  return (
    <span
      className={cx(
        "relative inline-flex h-2 w-2 rounded-full",
        state === "on" && "bg-good",
        state === "off" && "bg-faint",
        state === "warn" && "bg-warn",
      )}
    >
      {state === "on" && <span className="absolute inset-0 animate-ping rounded-full bg-good opacity-30 motion-reduce:hidden" />}
    </span>
  );
}

function BatteryMeter({ level }: { level: number }) {
  const segs = 10;
  const lit = Math.round((Math.max(0, Math.min(100, level)) / 100) * segs);
  return (
    <span className="flex items-center gap-2.5" aria-label={`Battery ${level}%`}>
      <span className="flex gap-[2px]">
        {Array.from({ length: segs }, (_, i) => (
          <span
            key={i}
            className="h-3 w-[4px] rounded-[1px]"
            style={{ background: i < lit ? (level <= 20 ? "var(--color-warn)" : "var(--color-good)") : "var(--color-line)" }}
          />
        ))}
      </span>
      <span className="font-mono text-[12px] tabular text-paper">{level}%</span>
    </span>
  );
}

export function Sources({
  onDataChanged,
  initialError,
  leaderboardVisible = true,
  onPrivacyChanged,
}: {
  onDataChanged: () => Promise<void> | void;
  initialError?: string | null;
  leaderboardVisible?: boolean;
  onPrivacyChanged?: (visible: boolean) => void;
}) {
  const [sources, setSources] = useState<ConnectedSource[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<number | null>(null);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [appleToken, setAppleToken] = useState<{ token: string; webhookUrl: string } | null>(null);
  const [minting, setMinting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(
    initialError ? (SOURCE_ERRORS[initialError] ?? "Could not connect Google Health. Please try again.") : null,
  );
  const { copied, copy } = useCopy();
  const { armed, arm } = useArm();

  const load = () =>
    api
      .sources()
      .then((res) => {
        setSources(res.sources);
        setLoadError(null);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Could not load sources"));

  useEffect(() => {
    void load();
  }, []);

  if (!sources) {
    if (loadError)
      return (
        <div className="mx-auto max-w-md space-y-4 py-16">
          <InlineError>{loadError}</InlineError>
          <Button onClick={() => void load()}>Try again</Button>
        </div>
      );
    return <SourcesSkeleton />;
  }

  const google = sources.find((s) => s.provider === "google_health");
  const apple = sources.find((s) => s.provider === "apple_health");
  const connected = google?.status === "connected";

  const runSync = async (days: number) => {
    setSyncing(days);
    setSyncMsg(null);
    try {
      const res = await api.sync(days, Math.min(days, 14));
      const first = res.results[0];
      setSyncMsg(
        first?.ok ? { ok: true, text: `Synced the last ${days} days.` } : { ok: false, text: first?.error || "Sync finished with no result." },
      );
      await load();
      await onDataChanged();
    } catch (err) {
      setSyncMsg({ ok: false, text: err instanceof Error ? err.message : "Sync failed" });
    } finally {
      setSyncing(null);
    }
  };

  const disconnect = async () => {
    if (armed !== "disconnect") {
      arm("disconnect");
      return;
    }
    arm(null);
    setDisconnecting(true);
    try {
      await api.disconnectSource("google_health");
      await load();
      await onDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not disconnect");
    } finally {
      setDisconnecting(false);
    }
  };

  const mint = async () => {
    setMinting(true);
    try {
      const res = await api.createAppleToken();
      setAppleToken(res);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not create token");
    } finally {
      setMinting(false);
    }
  };

  const wipe = async () => {
    if (!window.confirm("Delete all saved health data, disconnect your devices, and sign out connected AI apps?")) return;
    setWiping(true);
    try {
      await api.wipeData();
      setAppleToken(null);
      await load();
      await onDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Wipe failed");
    } finally {
      setWiping(false);
    }
  };

  const toggleLeaderboard = async () => {
    setSavingPrivacy(true);
    try {
      const next = !leaderboardVisible;
      await api.updatePrivacy(next);
      invalidateLeaderboard();
      onPrivacyChanged?.(next);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update sharing setting");
    } finally {
      setSavingPrivacy(false);
    }
  };

  return (
    <div className="space-y-14">
      <PageHeader
        title="Devices"
        lede="Your wearables sync automatically every 30 minutes. Health only reads your data and never modifies it."
      />

      {actionError && <InlineError>{actionError}</InlineError>}

      {/* Google Health */}
      <Section
        title="Google Health"
        meta="Fitbit · Pixel Watch"
        action={
          <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
            <StatusDot state={connected ? (google?.lastSyncError ? "warn" : "on") : "off"} />
            {connected ? "connected" : "not connected"}
          </span>
        }
      >
        <div className="panel p-5 sm:p-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="text-[13px] leading-relaxed text-muted">
              {google ? (
                <>
                  Last synced <span className="font-mono text-paper">{fmtRelative(google.lastSyncAt).toLowerCase()}</span>
                  <br />
                  <span className="text-faint">Syncs automatically every 30 minutes</span>
                </>
              ) : (
                <span>Works with Fitbit and Pixel Watch. Read-only access — disconnect anytime.</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {connected ? (
                <>
                  <Button
                    variant="primary"
                    pending={syncing === 30}
                    disabled={syncing !== null}
                    icon={<RefreshCw className="h-3.5 w-3.5" />}
                    onClick={() => void runSync(30)}
                  >
                    Sync now
                  </Button>
                  <Button pending={syncing === 90} disabled={syncing !== null} onClick={() => void runSync(90)}>
                    Import 90 days
                  </Button>
                  <Button variant={armed === "disconnect" ? "danger" : "quiet"} pending={disconnecting} onClick={() => void disconnect()}>
                    {armed === "disconnect" ? "Confirm disconnect" : "Disconnect"}
                  </Button>
                </>
              ) : (
                <a
                  href="/sources/google-health/connect"
                  className="inline-flex h-9.5 items-center gap-2 rounded-lg bg-paper px-4.5 text-[13px] font-semibold text-ink-0 transition-colors hover:bg-paper/90 active:scale-[0.98]"
                >
                  Connect Google Health <ArrowUpRight className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>

          {(syncing !== null || syncMsg) && (
            <div className="rise-in mt-5 flex items-center gap-2 text-[12.5px]" aria-live="polite">
              {syncing !== null ? (
                <span className="text-muted">Syncing your last {syncing} days… this can take a moment</span>
              ) : syncMsg ? (
                <span className={syncMsg.ok ? "text-good" : "text-bad"}>
                  {syncMsg.ok ? "✓ " : "✕ "}
                  {syncMsg.text}
                </span>
              ) : null}
            </div>
          )}

          {google?.lastSyncError && (
            <div className="mt-5">
              <InlineError>Sync issue: {google.lastSyncError}</InlineError>
            </div>
          )}

          {google && google.devices.length > 0 && (
            <div className="mt-6 divide-y divide-line border-t border-line">
              {google.devices.map((d, i) => (
                <div key={i} className="flex flex-wrap items-center justify-between gap-3 py-4 last:pb-0">
                  <div>
                    <div className="text-[14px] text-paper">{d.deviceVersion ?? d.deviceType ?? "Device"}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-faint">last seen {d.lastSyncTime ?? "—"}</div>
                  </div>
                  {d.batteryLevel !== undefined && <BatteryMeter level={d.batteryLevel} />}
                </div>
              ))}
            </div>
          )}
        </div>
      </Section>

      {/* Apple Health */}
      <Section
        title="Apple Health"
        meta="iPhone & Apple Watch"
        action={
          <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
            <StatusDot state={apple?.hasIngestToken ? "on" : "off"} />
            {apple?.hasIngestToken ? "ready" : "not set up"}
          </span>
        }
      >
        <div className="panel p-5 sm:p-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <p className="max-w-lg text-[13.5px] leading-relaxed text-muted">
              Sync from your iPhone or Apple Watch using the Health Auto Export app or an iOS Shortcut.
            </p>
            <Button pending={minting} onClick={() => void mint()}>
              {apple?.hasIngestToken ? "Reset setup key" : "Set up Apple Health"}
            </Button>
          </div>

          {appleToken && (
            <div className="rise-in mt-5 space-y-3 rounded-xl border border-good/30 bg-good/8 p-4">
              <div className="text-[12px] font-semibold text-good">Shown once — paste into Health Auto Export</div>
              <div className="flex items-center justify-between gap-3">
                <code className="min-w-0 break-all font-mono text-[12px] text-paper">
                  <span className="text-faint">URL: </span>
                  {appleToken.webhookUrl}
                </code>
                <CopyButton copied={copied === "url"} onCopy={() => void copy("url", appleToken.webhookUrl)} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <code className="min-w-0 break-all font-mono text-[12px] text-paper">
                  <span className="text-faint">Header Authorization: Bearer </span>
                  {appleToken.token}
                </code>
                <CopyButton copied={copied === "token"} onCopy={() => void copy("token", appleToken.token)} />
              </div>
            </div>
          )}
        </div>
      </Section>

      {/* Privacy & data */}
      <Section title="Privacy & data">
        <div className="space-y-4">
          <div className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <h3 className="text-[14px] font-medium text-paper">Member leaderboard</h3>
              <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted">
                Share daily highlights (steps, average sleep, active minutes, workouts) with other signed-in members. Never public.
              </p>
            </div>
            <Button pending={savingPrivacy} onClick={() => void toggleLeaderboard()}>
              {leaderboardVisible ? "Opt out" : "Share highlights"}
            </Button>
          </div>

          <div className="flex flex-col gap-5 rounded-2xl border border-bad/30 bg-bad/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <h3 className="text-[14px] text-paper">Delete all my data</h3>
              <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted">
                Disconnects your devices, removes all saved health history, and disconnects AI apps. You can reconnect anytime.
              </p>
            </div>
            <Button variant="danger" pending={wiping} icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => void wipe()}>
              {wiping ? "Deleting" : "Delete all data"}
            </Button>
          </div>
        </div>
      </Section>
    </div>
  );
}
