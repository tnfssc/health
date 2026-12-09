import { Check, Copy, KeyRound, Play, Plus, Terminal, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ApiKeySummary, OAuthSessionSummary } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { fmtRelative } from "../lib/format.ts";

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

export function ConnectMcp() {
  const [mcpUrl, setMcpUrl] = useState("https://health.sharath.page/mcp");
  const [apiKeys, setApiKeys] = useState<ApiKeySummary[]>([]);
  const [sessions, setSessions] = useState<OAuthSessionSummary[]>([]);
  const [clientTab, setClientTab] = useState<ClientTab>("claude");
  const [copied, setCopied] = useState<string | null>(null);

  // New API Key state
  const [keyName, setKeyName] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);

  // Interactive CLI Playground state
  const [command, setCommand] = useState("today");
  const [output, setOutput] = useState<string>("");
  const [running, setRunning] = useState(false);

  const loadCreds = () => {
    api.mcpCredentials().then((res) => {
      setMcpUrl(res.mcpUrl);
      setApiKeys(res.apiKeys);
      setSessions(res.oauthSessions);
    });
  };

  useEffect(() => {
    loadCreds();
    runCommand("help");
  }, []);

  const copy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1800);
  };

  const runCommand = async (cmd: string) => {
    setCommand(cmd);
    setRunning(true);
    try {
      const res = await api.evalMcp(cmd);
      setOutput(res.output);
    } catch (err) {
      setOutput(err instanceof Error ? err.message : "Error running command");
    } finally {
      setRunning(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyName.trim()) return;
    const res = await api.createApiKey(keyName.trim());
    setCreatedKey(res.key);
    setKeyName("");
    loadCreds();
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">Single-Tool MCP</div>
        <h1 className="text-2xl font-semibold tracking-tight text-white mt-0.5">Connect Any AI Client</h1>
        <p className="text-sm text-zinc-400 mt-1">
          One clean CLI-style MCP tool (<code className="text-emerald-300">health</code>) with OAuth 2.1 + PKCE and optional API keys.
        </p>
      </div>

      {/* Endpoint URL banner */}
      <div className="card-surface card-glow-emerald rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-zinc-400">MCP Server URL (Streamable HTTP)</div>
          <code className="text-sm sm:text-base font-mono text-emerald-300 break-all">{mcpUrl}</code>
        </div>
        <button
          onClick={() => copy("url", mcpUrl)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs transition shrink-0 cursor-pointer"
        >
          {copied === "url" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied === "url" ? "Copied" : "Copy URL"}
        </button>
      </div>

      {/* Client Setup Tabs */}
      <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap gap-1.5 border-b border-white/[0.07] pb-3">
          {(
            [
              ["claude", "Claude (Web / Mobile / Desktop)"],
              ["claude-code", "Claude Code"],
              ["chatgpt", "ChatGPT"],
              ["cursor", "Cursor / Windsurf"],
              ["apikey", "Bearer API Key"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setClientTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                clientTab === id ? "bg-white/10 text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {clientTab === "claude" && (
          <ol className="text-sm text-zinc-300 space-y-2 list-decimal list-inside">
            <li>Open Claude → <strong>Settings → Connectors → Add custom connector</strong>.</li>
            <li>Paste <code className="text-emerald-300">{mcpUrl}</code> and click Add.</li>
            <li>Click <strong>Connect</strong> and sign in with your allowlisted Google account.</li>
          </ol>
        )}

        {clientTab === "claude-code" && (
          <div className="space-y-2">
            <p className="text-xs text-zinc-400">Run once in your terminal:</p>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-black/50 border border-white/10 px-4 py-3 font-mono text-xs text-emerald-300">
              <span className="overflow-x-auto">claude mcp add --transport http health {mcpUrl}</span>
              <button
                onClick={() => copy("cc", `claude mcp add --transport http health ${mcpUrl}`)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300 shrink-0 cursor-pointer"
              >
                {copied === "cc" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        )}

        {clientTab === "chatgpt" && (
          <ol className="text-sm text-zinc-300 space-y-2 list-decimal list-inside">
            <li>Open ChatGPT → <strong>Settings → Apps &amp; Connectors → Create</strong> (enable Developer Mode if needed).</li>
            <li>Set MCP Server URL to <code className="text-emerald-300">{mcpUrl}</code> with Authentication = <strong>OAuth</strong>.</li>
            <li>Complete the Google sign-in prompt to authorize your account.</li>
          </ol>
        )}

        {clientTab === "cursor" && (
          <div className="space-y-2">
            <p className="text-xs text-zinc-400">Add to <code className="text-zinc-200">.cursor/mcp.json</code> (OAuth via mcp-remote or direct HTTP):</p>
            <pre className="rounded-xl bg-black/50 border border-white/10 p-4 font-mono text-xs text-zinc-200 overflow-x-auto">
{JSON.stringify(
  {
    mcpServers: {
      health: {
        url: mcpUrl,
      },
    },
  },
  null,
  2,
)}
            </pre>
          </div>
        )}

        {clientTab === "apikey" && (
          <div className="space-y-2">
            <p className="text-xs text-zinc-400">For clients that don&apos;t support OAuth/DCR, create a Personal API Key below and pass it as a Bearer header:</p>
            <pre className="rounded-xl bg-black/50 border border-white/10 p-4 font-mono text-xs text-zinc-200 overflow-x-auto">
{JSON.stringify(
  {
    mcpServers: {
      health: {
        url: mcpUrl,
        headers: {
          Authorization: "Bearer hk_YOUR_API_KEY",
        },
      },
    },
  },
  null,
  2,
)}
            </pre>
          </div>
        )}
      </div>

      {/* Live Interactive CLI Playground */}
      <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Live MCP CLI Playground</h2>
          </div>
          <span className="text-[11px] text-zinc-500">Exact output your AI agent receives</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_COMMANDS.map((q) => (
            <button
              key={q}
              onClick={() => runCommand(q)}
              className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] font-mono text-[11px] text-zinc-300 cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runCommand(command);
          }}
          className="flex gap-2"
        >
          <div className="flex-1 flex items-center gap-2 rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 font-mono text-xs">
            <span className="text-emerald-400 select-none">health &gt;</span>
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="today | day 2026-12-09 | sleep --stages | trends hrv --days 30"
              className="flex-1 bg-transparent text-zinc-100 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" /> Run
          </button>
        </form>

        <pre className="rounded-xl bg-[#06080c] border border-white/[0.07] p-4 font-mono text-xs text-zinc-200 overflow-x-auto whitespace-pre-wrap max-h-96 overflow-y-auto leading-relaxed">
          {running ? "Running..." : output || "Run a command above."}
        </pre>
      </div>

      {/* Personal API Keys + OAuth Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">Personal API Keys</h3>
          </div>

          <form onSubmit={handleCreateKey} className="flex gap-2">
            <input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="e.g. Cursor laptop"
              className="flex-1 rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-emerald-500/50"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Create
            </button>
          </form>

          {createdKey && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 space-y-1.5">
              <div className="text-[11px] text-emerald-300 font-medium">
                Copy this key now — it won&apos;t be shown again:
              </div>
              <div className="flex items-center justify-between gap-2 font-mono text-xs text-white break-all">
                <span>{createdKey}</span>
                <button
                  onClick={() => copy("newkey", createdKey)}
                  className="p-1.5 rounded-lg hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  {copied === "newkey" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-white/[0.06]">
            {apiKeys.length === 0 ? (
              <div className="text-xs text-zinc-500 py-3">No personal API keys created.</div>
            ) : (
              apiKeys.map((k) => (
                <div key={k.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-zinc-200">{k.name}</div>
                    <div className="text-zinc-500 font-mono">
                      {k.prefix}… · last used {fmtRelative(k.lastUsedAt)}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await api.deleteApiKey(k.id);
                      loadCreds();
                    }}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    title="Revoke key"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Connected OAuth MCP Clients</h3>
          <div className="divide-y divide-white/[0.06]">
            {sessions.length === 0 ? (
              <div className="text-xs text-zinc-500 py-3">
                No OAuth MCP clients connected yet. Connect Claude, ChatGPT, or mcpc using the URL above.
              </div>
            ) : (
              sessions.map((s) => (
                <div key={s.clientId} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-zinc-200">{s.clientName || "MCP Client"}</div>
                    <div className="text-zinc-500 font-mono">
                      {s.clientId.slice(0, 8)}… · connected {fmtRelative(s.createdAt)}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await api.revokeOAuthClient(s.clientId);
                      loadCreds();
                    }}
                    className="px-2.5 py-1 rounded-lg text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 cursor-pointer"
                  >
                    Revoke
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
