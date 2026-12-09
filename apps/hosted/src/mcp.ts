import { createHealthApi, createServer, spec, type Spec, type Tool } from "mcp-google-health";
import type { Config } from "./config.ts";
import { decrypt, encrypt } from "./crypto.ts";
import { GoogleGrantRevoked, refreshAccessToken, type GoogleClient } from "./google.ts";
import type { Store } from "./store.ts";

/**
 * The hosted server is read-only and has no filesystem of its own, so it drops the write tools
 * and the TCX export's save-to-file option.
 */
function hostedTool(tool: Tool): Tool {
  if (!tool.response) return tool;
  const { response, ...rest } = tool;
  const inputSchema = structuredClone(tool.inputSchema);
  delete inputSchema.properties[response.pathArg];
  inputSchema.required = inputSchema.required.filter((name) => name !== response.pathArg);
  return {
    ...rest,
    description:
      "Export one exercise as TCX with GPS track, heart rate, and laps. Needs the location scope.",
    inputSchema,
  };
}

export const hostedSpec: Spec = {
  ...spec,
  server: {
    ...spec.server,
    instructions:
      "Reads Google Health (Fitbit, Pixel Watch) data through the Google Health API v4. Start with list_data_types, then list_data_points, reconcile_data_points, or the roll-up tools.",
  },
  tools: spec.tools.filter((tool) => tool.annotations.readOnlyHint).map(hostedTool),
};

const reconnect = "Google access was revoked or expired. Reconnect this server in your MCP client.";

/** Hands out a user's Google access token, refreshing and caching it (encrypted) as needed. */
export function googleTokenProvider(
  userId: string,
  deps: { store: Store; config: Config; google: GoogleClient; now: () => number },
): () => Promise<string> {
  const { store, config, google, now } = deps;
  return async () => {
    const user = await store.getUser(userId);
    if (!user) throw new Error(reconnect);
    if (user.access_token_enc && user.access_expires_at && now() < user.access_expires_at - 60_000)
      return decrypt(user.access_token_enc, config.encryptionKey);
    try {
      const issuedAt = now();
      const tokens = await refreshAccessToken(
        google,
        decrypt(user.refresh_token_enc, config.encryptionKey),
      );
      await store.setAccessToken(
        userId,
        encrypt(tokens.access_token, config.encryptionKey),
        issuedAt + tokens.expires_in * 1000,
      );
      return tokens.access_token;
    } catch (error) {
      // A dead grant is useless to keep; deleting the user also ends their MCP sessions.
      if (error instanceof GoogleGrantRevoked) {
        await store.deleteUser(userId);
        throw new Error(reconnect, { cause: error });
      }
      throw error;
    }
  };
}

export function serverForUser(
  userId: string,
  version: string,
  deps: Parameters<typeof googleTokenProvider>[1],
) {
  const api = createHealthApi(googleTokenProvider(userId, deps), deps.google.fetch);
  return createServer(api, version, hostedSpec);
}
