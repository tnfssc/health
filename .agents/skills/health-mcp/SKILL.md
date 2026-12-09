---
name: health-mcp
description: Use the single-tool `health` MCP server (`https://health.sharath.page/mcp`) effectively to explore sleep, heart rate, HRV, activity, workouts, and trends.
---

# Using the `health` MCP Tool

The `health` MCP server exposes **one read-only CLI-style tool**: `health({ command: string })`.

## Discovery First

When starting a fresh session or unsure of available dates/sources, call:

```text
health({ command: "help" })
```

This returns the user's timezone, connected sources, earliest/latest tracked dates, and every command. For detailed flags on one command, run `help <subcommand>`.

## Command Reference

| Command | What it returns |
| :--- | :--- |
| `today` | Latest tracked day snapshot: steps, distance, calories, AZM, sleep, RHR, HRV, SpO2, skin temp vs baseline, workouts, device battery |
| `day <YYYY-MM-DD>` | Deep dive on one day: vitals vs 30d baselines, sleep stages, workouts, hourly HR + step timeline |
| `summary [--days N \| START..END]` | Compact daily metrics table (default 7d, max 90d) |
| `sleep [--days N \| YYYY-MM-DD] [--stages]` | Sleep sessions; add `--stages` (or a specific date) for exact minute-by-minute stage intervals |
| `vitals [--days N]` | RHR, HRV (avg + deep RMSSD), SpO2 range, respiratory rate, skin temp vs baseline |
| `hr [YYYY-MM-DD] [--intraday]` | Daily HR range or 15-minute intraday HR + step buckets |
| `workouts [--limit N]` | Recent logged workouts with duration, distance, calories, HR avg/max |
| `body` | Weight & height history with trend delta |
| `trends <metric> [--days N]` | Avg, min, max, best day, and sparkline for `steps\|sleep\|rhr\|hrv\|spo2\|resp\|calories\|distance\|azm\|hr` |
| `compare <A..B> <C..D>` | Side-by-side averages for two date ranges (e.g. `compare 2026-11-26..2026-12-02 2026-12-03..2026-12-09`) |
| `sources` | Connected providers, paired devices, battery, last sync time |
| `sync [--days N]` | Trigger an immediate sync from connected cloud sources into D1 |

Append `--json` to any command when you need exact structured JSON for calculations or charts.

## Recommended Agent Workflows

- **Morning check-in:** Call `today`, then `sleep --days 1 --stages` if the user asks how they slept.
- **"What happened on Tuesday?":** Call `day YYYY-MM-DD` (includes hourly HR/steps + workouts + baselines); add `hr YYYY-MM-DD --intraday` for 15-minute resolution.
- **Recovery / trend analysis:** Call `vitals --days 30` and `trends hrv --days 30` (or `compare` two weeks) rather than fetching days one by one.
- **Stale data:** If `today` shows an older date than expected, run `sync` once and re-query.
