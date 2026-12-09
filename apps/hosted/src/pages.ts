import { healthScopes } from "./google.ts";

export function escape(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${escape(title)}</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem; color: #1a1a1a; }
  code { background: #f2f2f2; padding: 0.1rem 0.3rem; border-radius: 4px; word-break: break-all; }
  input, button { font: inherit; padding: 0.4rem 0.7rem; }
  button { cursor: pointer; }
  .danger { background: #b3261e; color: #fff; border: 0; border-radius: 4px; }
  @media (prefers-color-scheme: dark) { body { background: #121212; color: #e6e6e6; } code { background: #2a2a2a; } }
</style>
</head>
<body>
<h1>${escape(title)}</h1>
${body}
</body>
</html>`;
}

export function homePage(mcpUrl: string): string {
  const scopes = healthScopes.map((scope) => `<li><code>${escape(scope)}</code></li>`).join("");
  return page(
    "Google Health MCP",
    `<p>Gives an AI agent read-only access to your Fitbit, Fitbit Air, and Pixel Watch data through the Google Health API.</p>
<h2>Connect</h2>
<p>Add this URL as a remote MCP server (in Claude: Settings → Connectors → Add custom connector):</p>
<p><code>${escape(mcpUrl)}</code></p>
<p>Your client opens a Google sign-in. Google will warn that the app is unverified; this is a small private deployment.</p>
<h2>Privacy</h2>
<ul>
  <li>We store your Google account ID, email, and an encrypted Google refresh token. Nothing else.</li>
  <li>Health data passes through to your agent and is never stored or logged.</li>
  <li>Requested scopes, all read-only:<ul>${scopes}</ul></li>
</ul>
<h2>Delete your account</h2>
<p><a href="/account/delete">Delete my account and revoke access</a>. You can also remove access at <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>; we delete your data the next time we see the revoked grant.</p>
<p>Not affiliated with Google or Fitbit. Not a medical device.</p>`,
  );
}

export function messagePage(title: string, message: string, status = 400): Response {
  return html(page(title, `<p>${escape(message)}</p>`), status);
}

export function invitePage(params: URLSearchParams, wrong: boolean): Response {
  const hidden = [...params]
    .filter(([key]) => key !== "invite")
    .map(([key, value]) => `<input type="hidden" name="${escape(key)}" value="${escape(value)}">`)
    .join("\n");
  return html(
    page(
      "Invite code",
      `${wrong ? "<p><strong>That code is not valid.</strong></p>" : ""}
<p>This server is invite-only. Enter your invite code to continue to Google sign-in.</p>
<form method="get" action="/authorize">
${hidden}
<input name="invite" autocomplete="off" required autofocus>
<button type="submit">Continue</button>
</form>`,
    ),
    wrong ? 403 : 200,
  );
}

export function deleteConfirmPage(email: string, ticket: string): Response {
  return html(
    page(
      "Delete account",
      `<p>Delete the account for <strong>${escape(email)}</strong>? This revokes Google access, signs out every connected MCP client, and erases everything we store. It cannot be undone.</p>
<form method="post" action="/account/delete">
<input type="hidden" name="ticket" value="${escape(ticket)}">
<button class="danger" type="submit">Delete my account</button>
</form>`,
    ),
    200,
  );
}

function html(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'",
      "x-frame-options": "DENY",
    },
  });
}

export function htmlResponse(body: string): Response {
  return html(body, 200);
}
