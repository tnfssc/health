// Stateless Streamable HTTP MCP endpoint exposing ONE single CLI-style tool: `health`.
// Compliant with MCP 2025-03-26 / 2025-11-25 JSON-RPC 2.0 over HTTP.

import type { Context } from "hono";
import { authenticateMcpBearer } from "../auth/oauth-server.ts";
import type { AppEnv } from "../env.ts";
import { publicUrl } from "../env.ts";
import { runHealthCli } from "./cli.ts";

type JsonRpcRequest = {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
};

const TOOL_DEF = {
  name: "health",
  description:
    "Explore your personal wearable health data (Fitbit, Pixel Watch, Apple Health) via concise CLI-style commands. Start with command='help' to discover all subcommands, connected sources, and available date range. Examples: 'today', 'day 2026-12-09', 'summary --days 14', 'sleep --stages', 'vitals --days 30', 'trends hrv --days 30', 'workouts', 'sync'. Append '--json' to any command for structured JSON.",
  inputSchema: {
    type: "object",
    properties: {
      command: {
        type: "string",
        description:
          "CLI command string to execute (e.g. 'help', 'today', 'day 2026-12-09', 'sleep --days 7 --stages', 'trends steps --days 30'). Defaults to 'help'.",
      },
    },
    required: ["command"],
    additionalProperties: false,
  },
  annotations: {
    title: "Health Telemetry CLI",
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
};

function rpcResult(id: string | number | null, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id: string | number | null, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

async function handleOneMessage(
  env: AppEnv,
  userId: string,
  msg: JsonRpcRequest,
): Promise<Record<string, unknown> | null> {
  const id = msg.id ?? null;

  // Notifications have no id and require no JSON-RPC response body
  if (msg.method.startsWith("notifications/")) {
    return null;
  }

  switch (msg.method) {
    case "initialize": {
      const clientVersion =
        typeof msg.params?.["protocolVersion"] === "string"
          ? msg.params["protocolVersion"]
          : "2025-03-26";
      return rpcResult(id, {
        protocolVersion: clientVersion,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: {
          name: "health",
          version: "1.0.0",
        },
        instructions:
          "Use the single `health` tool with CLI-style commands. Call `health({ command: 'help' })` first to discover subcommands and available data range, or jump straight to `today`, `summary --days 7`, `sleep --stages`, `vitals`, or `day YYYY-MM-DD`.",
      });
    }

    case "ping":
      return rpcResult(id, {});

    case "tools/list":
      return rpcResult(id, { tools: [TOOL_DEF] });

    case "tools/call": {
      const name = msg.params?.["name"];
      const args = (msg.params?.["arguments"] ?? {}) as Record<string, unknown>;
      if (name !== "health") {
        return rpcResult(id, {
          isError: true,
          content: [{ type: "text", text: `Unknown tool '${String(name)}'. Only the 'health' tool is available.` }],
        });
      }
      const command = typeof args["command"] === "string" ? args["command"] : "help";
      try {
        const text = await runHealthCli(env, userId, command);
        return rpcResult(id, {
          content: [{ type: "text", text }],
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Command failed.";
        return rpcResult(id, {
          isError: true,
          content: [{ type: "text", text: `Error: ${message}` }],
        });
      }
    }

    default:
      return rpcError(id, -32601, `Method not found: ${msg.method}`);
  }
}

export async function handleMcpRequest(c: Context<{ Bindings: AppEnv }>): Promise<Response> {
  const auth = await authenticateMcpBearer(c.env, c.req.header("authorization"));
  if (!auth) {
    const metadataUrl = `${publicUrl(c.env)}/.well-known/oauth-protected-resource/mcp`;
    return c.json(
      { error: "unauthorized", message: "Missing or invalid Bearer token." },
      401,
      {
        "www-authenticate": `Bearer error="invalid_token", error_description="Authentication required", resource_metadata="${metadataUrl}"`,
        "access-control-expose-headers": "WWW-Authenticate, Mcp-Session-Id, Mcp-Protocol-Version",
      },
    );
  }

  if (c.req.method === "GET") {
    // Stateless Streamable HTTP server doesn't hold long-lived SSE streams
    return c.body(null, 405);
  }

  if (c.req.method === "DELETE") {
    return c.body(null, 204);
  }

  const raw = await c.req.json().catch(() => null);
  if (!raw || typeof raw !== "object") {
    return c.json(rpcError(null, -32700, "Parse error"), 400);
  }

  if (Array.isArray(raw)) {
    const responses: Record<string, unknown>[] = [];
    for (const item of raw as JsonRpcRequest[]) {
      const res = await handleOneMessage(c.env, auth.userId, item);
      if (res) responses.push(res);
    }
    if (responses.length === 0) return c.body(null, 202);
    return c.json(responses, 200);
  }

  const res = await handleOneMessage(c.env, auth.userId, raw as JsonRpcRequest);
  if (!res) return c.body(null, 202);
  return c.json(res, 200);
}
