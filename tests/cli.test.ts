import { describe, expect, it } from "vitest";
import { parseCliCommand } from "../src/server/mcp/cli.ts";

describe("parseCliCommand", () => {
  it("defaults empty input to help", () => {
    expect(parseCliCommand("")).toEqual({ cmd: "help", args: [], flags: {} });
    expect(parseCliCommand("   ")).toEqual({ cmd: "help", args: [], flags: {} });
  });

  it("strips optional leading 'health' prefix", () => {
    expect(parseCliCommand("health today")).toEqual({ cmd: "today", args: [], flags: {} });
    expect(parseCliCommand("health sleep --days 7 --stages")).toEqual({
      cmd: "sleep",
      args: [],
      flags: { days: "7", stages: true },
    });
  });

  it("parses positional args, flags, --key=val, and boolean flags without swallowing positionals", () => {
    expect(parseCliCommand("sleep --stages 2026-12-08 --json")).toEqual({
      cmd: "sleep",
      args: ["2026-12-08"],
      flags: { stages: true, json: true },
    });
    expect(parseCliCommand("trends hrv --days=30")).toEqual({
      cmd: "trends",
      args: ["hrv"],
      flags: { days: "30" },
    });
    expect(parseCliCommand("compare 2026-12-01..2026-12-07 2026-12-08..2026-12-14")).toEqual({
      cmd: "compare",
      args: ["2026-12-01..2026-12-07", "2026-12-08..2026-12-14"],
      flags: {},
    });
  });

  it("supports -h shortcut", () => {
    expect(parseCliCommand("trends -h")).toEqual({
      cmd: "trends",
      args: [],
      flags: { help: true },
    });
  });
});
