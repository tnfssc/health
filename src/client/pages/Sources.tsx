import { ArrowUpRight, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ConnectedSource } from "../../shared/types.ts";
import { SourcesSkeleton } from "../components/Skeletons.tsx";
import { Button, CopyButton, InlineError, PageHeader, Section, cx } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { fmtRelative } from "../lib/format.ts";
import { useArm, useCopy } from "../lib/hooks.ts";

const SOURCE_ERRORS: Record<string, string> = {
  expired: "The Google Health authorization expired before it finished. Try connecting again.",
  missing_params: "Google returned without an authorization code. Try connecting again.",
  no_refresh_token: "Google didn’t grant offline access. Remove Health from your Google account’s third-party access, then reconnect.",
  access_denied: "Access was declined on the Google consent screen.",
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
            style={{ background: i < lit ? (level <= 20 ? "var(--color-warn)" : "var(--color-paper)") : "rgb(236 232 223 / 0.1)" }}
          />
        ))}
      </span>
      <span className="font-mono text-[12px] tabular text-paper">{level}%</span>
    </span>
  );
}

export function Sources({ onDataChanged, initialError }: { onDataChanged: () => Promise<void> | void; initialError?: string | null }) {
  const [sources, setSources] = useState<ConnectedSource[] | null>(null);
  const [publicUrl, setPublicUrl] = useState("https://health.sharath.page");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<number | null>(null);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [appleToken, setAppleToken] = useState<{ token: string; webhookUrl: string } | null>(null);
  const [minting, setMinting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [actionError, setActionError] = useState<string | null>(
    initialError ? (SOURCE_ERRORS[initialError] ?? `Google Health connection failed (${initialError}).`) : null,
  );
  const { copied, copy } = useCopy();
  const { armed, arm } = useArm();

  const load = () =>
    api
      .sources()
      .then((res) => {
        setSources(res.sources);
        setPublicUrl(res.publicUrl);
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
    if (!window.confirm("Wipe all synced health data, tokens, and connected MCP sessions?")) return;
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

  return (
    <div className="space-y-14">
      <PageHeader
        eyebrow="Data sources"
        title={
          <>
            Wearables <span className="italic text-muted">&amp; sync</span>
          </>
        }
        lede="Health only ever reads. Tokens are encrypted at rest, and Google Health auto-syncs every 30 minutes."
      />

      {actionError && <InlineError>{actionError}</InlineError>}

      {/* Google Health */}
      <Section
        title="Google Health"
        meta="Fitbit · Fitbit Air · Pixel Watch"
        action={
          <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
            <StatusDot state={connected ? (google?.lastSyncError ? "warn" : "on") : "off"} />
            {connected ? "connected" : (google?.status ?? "not connected")}
          </span>
        }
      >
        <div className="panel p-5 sm:p-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="font-mono text-[11.5px] leading-relaxed text-muted">
              {google ? (
                <>
                  last sync <span className="text-paper">{fmtRelative(google.lastSyncAt).toLowerCase()}</span>
                  {google.lastSyncStatus ? <span className="text-faint"> · {google.lastSyncStatus}</span> : null}
                  <br />
                  <span className="text-faint">auto-sync every 30 min via Cloudflare Cron</span>
                </>
              ) : (
                <span className="font-sans text-[13.5px]">Read-only scopes. Connecting asks Google for health data access separately from sign-in.</span>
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
                    Sync 30 days
                  </Button>
                  <Button pending={syncing === 90} disabled={syncing !== null} onClick={() => void runSync(90)}>
                    Backfill 90 days
                  </Button>
                  <Button variant={armed === "disconnect" ? "danger" : "quiet"} pending={disconnecting} onClick={() => void disconnect()}>
                    {armed === "disconnect" ? "Confirm disconnect" : "Disconnect"}
                  </Button>
                </>
              ) : (
                <a
                  href="/sources/google-health/connect"
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-signal px-5 text-[13px] font-medium text-signal-ink transition-transform hover:bg-[#e2f78f] active:scale-[0.97]"
                >
                  Connect Google Health <ArrowUpRight className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>

          {(syncing !== null || syncMsg) && (
            <div className="rise-in mt-5 flex items-center gap-2 font-mono text-[11.5px]" aria-live="polite">
              {syncing !== null ? (
                <span className="text-muted">pulling {syncing} days from Google Health… this can take a minute</span>
              ) : syncMsg ? (
                <span className={syncMsg.ok ? "text-good" : "text-[#f0b3a8]"}>
                  {syncMsg.ok ? "✓ " : "✕ "}
                  {syncMsg.text}
                </span>
              ) : null}
            </div>
          )}

          {google?.lastSyncError && (
            <div className="mt-5">
              <InlineError>Last sync error: {google.lastSyncError}</InlineError>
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
        meta="webhook · beta"
        action={
          <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
            <StatusDot state={apple?.hasIngestToken ? "on" : "off"} />
            {apple?.hasIngestToken ? "webhook ready" : "no token"}
          </span>
        }
      >
        <div className="panel p-5 sm:p-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <p className="max-w-lg text-[13.5px] leading-relaxed text-muted">
              Push Apple Watch and iPhone HealthKit data with Health Auto Export or an iOS Shortcut. No Apple cloud API involved.
            </p>
            <Button pending={minting} onClick={() => void mint()}>
              {apple?.hasIngestToken ? "Rotate ingest token" : "Generate ingest token"}
            </Button>
          </div>

          {appleToken && (
            <div className="rise-in mt-5 space-y-3 rounded-xl border border-[rgb(215_243_107/0.3)] bg-[rgb(215_243_107/0.05)] p-4">
              <div className="eyebrow !text-signal">Shown once · copy it now</div>
              <div className="flex items-center justify-between gap-3">
                <code className="min-w-0 break-all font-mono text-[12px] text-paper">
                  <span className="text-faint">POST </span>
                  {appleToken.webhookUrl}
                </code>
                <CopyButton copied={copied === "url"} onCopy={() => void copy("url", appleToken.webhookUrl)} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <code className="min-w-0 break-all font-mono text-[12px] text-paper">
                  <span className="text-faint">Authorization: Bearer </span>
                  {appleToken.token}
                </code>
                <CopyButton copied={copied === "token"} onCopy={() => void copy("token", appleToken.token)} />
              </div>
            </div>
          )}

          <div className="mt-5 font-mono text-[11px] text-faint">
            endpoint <span className="text-muted">{publicUrl}/api/ingest/apple-health</span> · Health Auto Export JSON &amp; custom Shortcuts
          </div>
        </div>
      </Section>

      {/* Danger zone */}
      <Section title="Danger zone">
        <div className="flex flex-col gap-5 rounded-2xl border border-[rgb(224_99_79/0.22)] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h3 className="text-[14px] text-paper">Wipe all synced health data</h3>
            <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted">
              Revokes Google tokens and deletes cached metrics, sleep, workouts, MCP sessions and API keys. Your invite stays active.
            </p>
          </div>
          <Button variant="danger" pending={wiping} icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => void wipe()}>
            {wiping ? "Wiping" : "Wipe all data"}
          </Button>
        </div>
      </Section>
    </div>
  );
}
