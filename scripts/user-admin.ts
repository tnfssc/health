#!/usr/bin/env node
// Admin helper to pre-create, list, or disable invite-only users in Cloudflare D1.
// Usage:
//   pnpm user:add alice@gmail.com [admin]
//   pnpm user:list
//   pnpm user:disable alice@gmail.com

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const DB_ID = "aef7811f-4033-4972-a707-675cff5b4ca9";
const [, , action, rawEmail, roleArg] = process.argv;
const isLocal = process.argv.includes("--local");

function runSql(sql: string) {
  const args = ["d1", "query", DB_ID, "--sql", sql, ...(isLocal ? ["--local"] : [])];
  const out = execFileSync("cf", args, { encoding: "utf8" });
  console.log(out);
}

if (action === "list") {
  runSql("SELECT id, email, name, role, status, timezone, datetime(created_at/1000, 'unixepoch') AS created FROM users ORDER BY created_at DESC;");
} else if (action === "add" && rawEmail) {
  const email = rawEmail.trim().toLowerCase().replace(/'/g, "''");
  const role = roleArg === "admin" ? "admin" : "user";
  const now = Date.now();
  const id = randomUUID();
  runSql(
    `INSERT INTO users (id, email, role, status, created_at, updated_at) VALUES ('${id}', '${email}', '${role}', 'active', ${now}, ${now}) ON CONFLICT(email) DO UPDATE SET status = 'active', role = excluded.role, updated_at = excluded.updated_at;`,
  );
  console.log(`Enabled user: ${email} (${role})`);
} else if (action === "disable" && rawEmail) {
  const email = rawEmail.trim().toLowerCase().replace(/'/g, "''");
  runSql(`UPDATE users SET status = 'disabled', updated_at = ${Date.now()} WHERE email = '${email}';`);
  console.log(`Disabled user: ${email}`);
} else {
  console.error("Usage: pnpm user:add <email> [admin] | pnpm user:list | pnpm user:disable <email>");
  process.exit(1);
}
