import { CornerDownLeft, Plus } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { ApiKeySummary, OAuthSessionSummary } from "../../shared/types.ts";
import { ListRowsSkeleton } from "../components/Skeletons.tsx";
import { Button, CopyButton, EmptyNote, InlineError, LoadingBar, PageHeader, Section, Segmented, cx } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { fmtRelative } from "../lib/format.ts";
import { useArm, useCopy } from "../lib/hooks.ts";

const QUICK_COMMANDS = [
  "help",
  "today",
  "summary --days 7",
  "sleep --days 3 --stages",
  "vitals --days 14",
  "trends steps --days 30",
  "workouts --limit 5",
  "sources",
];

type ClientTab = "claude" | "claude-code" | "chatgpt" | "cursor" | "apikey";

function Code({ children, onCopy, copied }: { children: string; onCopy: () => void; copied: boolean }) {
  return (
    <div className="group relative rounded-xl border border-line bg-ink-0">
      <pre className="overflow-x-auto px-4 py-3.5 pr-24 font-mono text-[12px] leading-relaxed text-paper">{children}</pre>
      <CopyButton copied={copied} onCopy={onCopy} className="absolute right-1.5 top-1.5" />
    </div>
  );
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="space-y-3">
      {items.map((it, i) => (
        <li key={i} className="grid grid-cols-[28px_1fr] text-[13.5px] leading-relaxed text-muted">
          <span className="pt-[3px] font-mono text-[11px] text-faint">{String(i + 1).padStart(2, "0")}</span>
          <span>{it}</span>
        </li>
      ))}
    </ol>
  );
}

const K = ({ children }: { children: React.ReactNode }) => <span className="text-paper">{children}</span>;

export function ConnectMcp() {
  const [mcpUrl, setMcpUrl] = useState("https://health.sharath.page/mcp");
  const [apiKeys, setApiKeys] = useState<ApiKeySummary[] | null>(null);
  const [sessions, setSessions] = useState<OAuthSessionSummary[] | null>(null);
  const [credsError, setCredsError] = useState<string | null>(null);
  const [clientTab, setClientTab] = useState<ClientTab>("claude");
  const { copied, copy } = useCopy();
  const { armed, arm } = useArm();

  const [keyName, setKeyName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  const [command, setCommand] = useState("help");
  const [output, setOutput] = useState<string>("");
  const [lastRun, setLastRun] = useState<{ cmd: string; ms: number; ok: boolean } | null>(null);
  const [running, setRunning] = useState(false);
  const history = useRef<string[]>([]);
  const histIdx = useRef(-1);
  const runId = useRef(0);

  const loadCreds = () =>
    api
      .mcpCredentials()
      .then((res) => {
        setMcpUrl(res.mcpUrl);
        setApiKeys(res.apiKeys);
        setSessions(res.oauthSessions);
        setCredsError(null);
      })
      .catch((err) => setCredsError(err instanceof Error ? err.message : "Could not load credentials"));

  const runCommand = async (cmd: string) => {
    const c = cmd.trim();
    if (!c) return;
    setCommand(c);
    if (history.current[0] !== c) history.current.unshift(c);
    histIdx.current = -1;
    const id = ++runId.current;
    setRunning(true);
    const t0 = performance.now();
    try {
      const res = await api.evalMcp(c);
      if (id !== runId.current) return;
      setOutput(res.output);
      setLastRun({ cmd: c, ms: Math.round(performance.now() - t0), ok: true });
    } catch (err) {
      if (id !== runId.current) return;
      setOutput(err instanceof Error ? err.message : "Error running command");
      setLastRun({ cmd: c, ms: Math.round(performance.now() - t0), ok: false });
    } finally {
      if (id === runId.current) setRunning(false);
    }
  };

  useEffect(() => {
    void loadCreds();
    void runCommand("help");
  }, []);

  const handleCreateKey = async (e: FormEvent) => {
    e.preventDefault();
    if (!keyName.trim() || creating) return;
    setCreating(true);
    setKeyError(null);
    try {
      const res = await api.createApiKey(keyName.trim());
      setCreatedKey(res.key);
      setKeyName("");
      await loadCreds();
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : "Could not create key");
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (id: string, fn: () => Promise<unknown>) => {
    if (armed !== id) {
      arm(id);
      return;
    }
    arm(null);
    setRevoking(id);
    try {
      await fn();
      await loadCreds();
    } finally {
      setRevoking(null);
    }
  };

  const ccCmd = `claude mcp add --transport http health ${mcpUrl}`;
  const cursorJson = JSON.stringify({ mcpServers: { health: { url: mcpUrl } } }, null, 2);
  const bearerJson = JSON.stringify(
    { mcpServers: { health: { url: mcpUrl, headers: { Authorization: "Bearer hk_YOUR_API_KEY" } } } },
    null,
    2,
  );

  return (
    <div className="space-y-14">
      <PageHeader
        title="Connect MCP"
        lede={
          <>
            One read-only tool, <code className="font-mono text-[12.5px] font-medium text-paper">health</code>, speaks a compact CLI. OAuth 2.1 with
            PKCE for clients that support it; personal API keys for everything else.
          </>
        }
      />

      {/* Endpoint plate */}
      <div className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <div className="label-sm">Streamable HTTP endpoint</div>
          <code className="mt-1.5 block break-all font-mono text-[15px] font-medium text-paper sm:text-[17px]">{mcpUrl}</code>
        </div>
        <Button variant="primary" onClick={() => void copy("url", mcpUrl)} className="shrink-0">
          {copied === "url" ? "Copied to clipboard" : "Copy URL"}
        </Button>
      </div>

      {/* Client setup */}
      <Section title="Set up a client">
        <Segmented<ClientTab>
          ariaLabel="Client"
          value={clientTab}
          onChange={setClientTab}
          options={[
            { value: "claude", label: "Claude" },
            { value: "claude-code", label: "Claude Code" },
            { value: "chatgpt", label: "ChatGPT" },
            { value: "cursor", label: "Cursor / Windsurf" },
            { value: "apikey", label: "Bearer key" },
          ]}
        />
        <div key={clientTab} className="rise-in mt-6 max-w-2xl space-y-4">
          {clientTab === "claude" && (
            <Steps
              items={[
                <>
                  Open Claude (web, desktop or mobile) → <K>Settings → Connectors → Add custom connector</K>.
                </>,
                <>
                  Paste <code className="font-mono text-[12px] text-paper">{mcpUrl}</code> and add it.
                </>,
                <>
                  Press <K>Connect</K> and sign in with your invited Google account.
                </>,
              ]}
            />
          )}
          {clientTab === "claude-code" && (
            <>
              <p className="text-[13.5px] text-muted">Run once in your terminal:</p>
              <Code copied={copied === "cc"} onCopy={() => void copy("cc", ccCmd)}>
                {ccCmd}
              </Code>
            </>
          )}
          {clientTab === "chatgpt" && (
            <Steps
              items={[
                <>
                  Open ChatGPT → <K>Settings → Apps &amp; Connectors → Create</K> (enable Developer Mode if needed).
                </>,
                <>
                  Set the MCP server URL to <code className="font-mono text-[12px] text-paper">{mcpUrl}</code> with authentication{" "}
                  <K>OAuth</K>.
                </>,
                <>Complete the Google sign-in prompt to authorize your account.</>,
              ]}
            />
          )}
          {clientTab === "cursor" && (
            <>
              <p className="text-[13.5px] text-muted">
                Add to <code className="font-mono text-[12px] text-paper">.cursor/mcp.json</code> (OAuth via mcp-remote or direct HTTP):
              </p>
              <Code copied={copied === "cursor"} onCopy={() => void copy("cursor", cursorJson)}>
                {cursorJson}
              </Code>
            </>
          )}
          {clientTab === "apikey" && (
            <>
              <p className="text-[13.5px] text-muted">
                For clients without OAuth/DCR, create a personal API key below and send it as a Bearer header:
              </p>
              <Code copied={copied === "bearer"} onCopy={() => void copy("bearer", bearerJson)}>
                {bearerJson}
              </Code>
            </>
          )}
        </div>
      </Section>

      {/* Playground */}
      <Section title="Playground" meta="exact output your agent receives">
        <div className="overflow-hidden rounded-2xl border border-rail bg-rail text-rail-ink">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-rail-line px-3 py-2.5">
            {QUICK_COMMANDS.map((q) => (
              <button
                key={q}
                onClick={() => void runCommand(q)}
                className={cx(
                  "h-7 shrink-0 rounded-md px-2.5 font-mono text-[11.5px] transition-colors active:scale-[0.97]",
                  lastRun?.cmd === q ? "bg-rail-2 text-rail-ink" : "text-rail-muted hover:bg-rail-2/70 hover:text-rail-ink",
                )}
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runCommand(command);
            }}
            className="flex items-center gap-2 border-b border-rail-line px-4 py-2"
          >
            <span className="select-none font-mono text-[12px] font-semibold text-signal">health ›</span>
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => {
                const h = history.current;
                if (e.key === "ArrowUp" && h.length) {
                  e.preventDefault();
                  histIdx.current = Math.min(h.length - 1, histIdx.current + 1);
                  setCommand(h[histIdx.current]!);
                } else if (e.key === "ArrowDown" && h.length) {
                  e.preventDefault();
                  histIdx.current = Math.max(-1, histIdx.current - 1);
                  setCommand(histIdx.current === -1 ? "" : h[histIdx.current]!);
                }
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              aria-label="health command"
              placeholder="today · day 2026-12-09 · sleep --stages · trends hrv --days 30"
              className="h-9 min-w-0 flex-1 bg-transparent font-mono text-[12.5px] text-rail-ink outline-none placeholder:text-rail-muted/70"
            />
            <button
              type="submit"
              disabled={running}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-signal px-3 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <CornerDownLeft className="h-3.5 w-3.5" /> Run
            </button>
          </form>

          <LoadingBar active={running} className="-mt-px" />
          <pre
            className={cx(
              "max-h-[440px] min-h-[180px] overflow-auto whitespace-pre-wrap px-4 py-4 font-mono text-[12px] leading-[1.7] text-rail-ink/90 transition-opacity duration-200",
              running && "opacity-50",
              lastRun && !lastRun.ok && "text-[#fca5a5]",
            )}
          >
            {output || (running ? "" : "Run a command above.")}
          </pre>
          <div className="flex items-center justify-between border-t border-rail-line px-4 py-2 font-mono text-[11px] text-rail-muted">
            <span>
              {running ? "running…" : lastRun ? `${lastRun.ok ? "ok" : "error"} · ${lastRun.cmd} · ${lastRun.ms}ms` : "idle"}
            </span>
            {output && (
              <button
                type="button"
                onClick={() => void copy("out", output)}
                className="rounded-md px-2 py-1 font-mono text-[11px] text-rail-muted hover:bg-rail-2 hover:text-rail-ink"
              >
                {copied === "out" ? "Copied" : "Copy output"}
              </button>
            )}
          </div>
        </div>
      </Section>

      {credsError && <InlineError>{credsError}</InlineError>}

      <div className="grid gap-x-12 gap-y-14 lg:grid-cols-2">
        <Section title="Personal API keys" meta={apiKeys ? `${apiKeys.length} active` : undefined}>
          <form onSubmit={handleCreateKey} className="flex gap-2">
            <input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Name it — e.g. Cursor laptop"
              aria-label="Key name"
              className="h-9.5 min-w-0 flex-1 rounded-lg border border-line-strong bg-ink-1 px-3.5 text-[13px] text-paper outline-none transition-colors placeholder:text-faint focus:border-rail"
            />
            <Button type="submit" pending={creating} disabled={!keyName.trim()} icon={<Plus className="h-3.5 w-3.5" />}>
              Create
            </Button>
          </form>
          {keyError && (
            <div className="mt-3">
              <InlineError>{keyError}</InlineError>
            </div>
          )}

          {createdKey && (
            <div className="rise-in mt-4 rounded-xl border border-good/30 bg-good/8 p-4">
              <div className="text-[12px] font-semibold text-good">Shown once — copy it now</div>
              <div className="mt-2.5 flex items-center justify-between gap-3">
                <code className="break-all font-mono text-[12.5px] text-paper">{createdKey}</code>
                <CopyButton copied={copied === "newkey"} onCopy={() => void copy("newkey", createdKey)} />
              </div>
            </div>
          )}

          <div className="mt-4">
            {apiKeys === null ? (
              <ListRowsSkeleton />
            ) : apiKeys.length === 0 ? (
              <EmptyNote>No personal API keys yet.</EmptyNote>
            ) : (
              <div className="divide-y divide-line">
                {apiKeys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] text-paper">{k.name}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-faint">
                        {k.prefix}… · used {fmtRelative(k.lastUsedAt).toLowerCase()}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={armed === `k:${k.id}` ? "danger" : "quiet"}
                      pending={revoking === `k:${k.id}`}
                      onClick={() => void revoke(`k:${k.id}`, () => api.deleteApiKey(k.id))}
                    >
                      {armed === `k:${k.id}` ? "Confirm revoke" : "Revoke"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Section>

        <Section title="Connected OAuth clients" meta={sessions ? `${sessions.length} active` : undefined}>
          {sessions === null ? (
            <ListRowsSkeleton />
          ) : sessions.length === 0 ? (
            <EmptyNote>No OAuth clients yet. Connect Claude, ChatGPT or mcpc with the URL above.</EmptyNote>
          ) : (
            <div className="divide-y divide-line">
              {sessions.map((s) => (
                <div key={s.clientId} className="flex items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] text-paper">{s.clientName || "MCP client"}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-faint">
                      {s.clientId.slice(0, 8)}… · connected {fmtRelative(s.createdAt).toLowerCase()}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={armed === `o:${s.clientId}` ? "danger" : "quiet"}
                    pending={revoking === `o:${s.clientId}`}
                    onClick={() => void revoke(`o:${s.clientId}`, () => api.revokeOAuthClient(s.clientId))}
                  >
                    {armed === `o:${s.clientId}` ? "Confirm revoke" : "Revoke"}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}
