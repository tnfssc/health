import { AlertTriangle, BatteryCharging, Check, Copy, Link2, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ConnectedSource } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { fmtRelative } from "../lib/format.ts";

export function Sources({ onDataChanged }: { onDataChanged: () => void }) {
  const [sources, setSources] = useState<ConnectedSource[]>([]);
  const [publicUrl, setPublicUrl] = useState("https://health.sharath.page");
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [appleToken, setAppleToken] = useState<{ token: string; webhookUrl: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [wiping, setWiping] = useState(false);

  const load = () => {
    api.sources().then((res) => {
      setSources(res.sources);
      setPublicUrl(res.publicUrl);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const google = sources.find((s) => s.provider === "google_health");
  const apple = sources.find((s) => s.provider === "apple_health");

  const runSync = async (days: number) => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await api.sync(days, Math.min(days, 14));
      const first = res.results[0];
      setSyncMsg(first?.ok ? `Synced last ${days} days cleanly.` : first?.error || "Sync finished.");
      load();
      onDataChanged();
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">Data Sources</div>
        <h1 className="text-2xl font-semibold tracking-tight text-white mt-0.5">Wearables &amp; Sync</h1>
      </div>

      {/* Google Health */}
      <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
              <Link2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">Google Health</h2>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full border ${
                    google?.status === "connected"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                      : "bg-zinc-800 text-zinc-400 border-white/10"
                  }`}
                >
                  {google?.status === "connected" ? "Connected" : google?.status ?? "Not connected"}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Fitbit, Fitbit Air, Pixel Watch &amp; Google Health Connect (read-only scopes)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {google?.status === "connected" ? (
              <>
                <button
                  onClick={() => runSync(30)}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} /> Sync 30d
                </button>
                <button
                  onClick={() => runSync(90)}
                  disabled={syncing}
                  className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  Backfill 90d
                </button>
                <button
                  onClick={async () => {
                    await api.disconnectSource("google_health");
                    load();
                    onDataChanged();
                  }}
                  className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-medium cursor-pointer"
                >
                  Disconnect
                </button>
              </>
            ) : (
              <a
                href="/sources/google-health/connect"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs"
              >
                Connect Google Health
              </a>
            )}
          </div>
        </div>

        {syncMsg && <div className="text-xs text-emerald-300">{syncMsg}</div>}
        {google?.lastSyncError && (
          <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
            Last sync error: {google.lastSyncError}
          </div>
        )}

        {google && (
          <div className="text-xs text-zinc-500">
            Last synced: {fmtRelative(google.lastSyncAt)} · Auto-syncs every 30 minutes via Cloudflare Cron
          </div>
        )}

        {google && google.devices.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
            {google.devices.map((d, i) => (
              <div key={i} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-white">{d.deviceVersion ?? d.deviceType ?? "Device"}</div>
                  <div className="text-[11px] text-zinc-500">Last sync: {d.lastSyncTime ?? "—"}</div>
                </div>
                {d.batteryLevel !== undefined && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold tabular text-emerald-300">
                    <BatteryCharging className="w-4 h-4" /> {d.batteryLevel}%
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Apple Health Webhook Ingest (Ready for iPhone users!) */}
      <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center">
              <Smartphone className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">Apple Health (Webhook)</h2>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/25">
                  {apple?.hasIngestToken ? "Webhook Ready" : "Beta"}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Push Apple Watch / iPhone HealthKit data via Health Auto Export or an iOS Shortcut — no Apple cloud API required.
              </p>
            </div>
          </div>

          <button
            onClick={async () => {
              const res = await api.createAppleToken();
              setAppleToken(res);
              load();
            }}
            className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-zinc-100 text-xs font-medium cursor-pointer shrink-0"
          >
            {apple?.hasIngestToken ? "Rotate Ingest Token" : "Generate Ingest Token"}
          </button>
        </div>

        {appleToken && (
          <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-4 space-y-2 text-xs">
            <div className="text-sky-200 font-medium">POST endpoint &amp; Bearer token (shown once):</div>
            <div className="font-mono text-white break-all">URL: {appleToken.webhookUrl}</div>
            <div className="flex items-center justify-between gap-2 font-mono text-emerald-300 break-all">
              <span>Authorization: Bearer {appleToken.token}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(appleToken.token);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="p-1.5 rounded-lg hover:bg-white/10 shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        )}

        <div className="text-xs text-zinc-500">
          Endpoint: <code className="text-zinc-300">{publicUrl}/api/ingest/apple-health</code> · Compatible with Health Auto Export JSON &amp; custom iOS Shortcuts.
        </div>
      </div>

      {/* Danger Zone: Wipe Data */}
      <div className="rounded-2xl bg-rose-950/20 border border-rose-500/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-rose-200">Wipe All Synced Health Data</h3>
            <p className="text-xs text-rose-200/70 mt-0.5">
              Revokes Google tokens, deletes all cached metrics, sleep, workouts, MCP sessions, and API keys. Your invite stays active if you want to reconnect later.
            </p>
          </div>
        </div>
        <button
          disabled={wiping}
          onClick={async () => {
            if (!window.confirm("Wipe all synced health data, tokens, and connected MCP sessions?")) return;
            setWiping(true);
            await api.wipeData();
            setWiping(false);
            load();
            onDataChanged();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-200 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="w-3.5 h-3.5" /> {wiping ? "Wiping..." : "Wipe All Data"}
        </button>
      </div>
    </div>
  );
}
