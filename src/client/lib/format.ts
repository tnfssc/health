export function fmtDurationMins(mins: number | null | undefined): string {
  if (mins === null || mins === undefined) return "—";
  const rounded = Math.round(mins);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function fmtDurationSec(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "—";
  const m = Math.round(sec / 60);
  return fmtDurationMins(m);
}

export function fmtNumber(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return digits > 0 ? v.toFixed(digits) : Math.round(v).toLocaleString("en-US");
}

export function fmtKm(meters: number | null | undefined): string {
  if (meters === null || meters === undefined) return "—";
  return `${(meters / 1000).toFixed(2)} km`;
}

export function fmtShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function fmtFullDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function fmtClockFromOffset(iso: string, offsetSec = 0): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const d = new Date(ms + offsetSec * 1000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

export function fmtRelative(ms: number | null | undefined): string {
  if (!ms) return "Never";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function fmtMinuteOfDay(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function fmtWeekday(iso: string, style: "short" | "long" = "short"): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" });
}

/** "9 December" — editorial date without weekday/year. */
export function fmtDayMonth(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const month = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  return `${d} ${month}`;
}

export function fmtYear(iso: string): string {
  return iso.slice(0, 4);
}

export function dayOfMonth(iso: string): string {
  return String(Number(iso.slice(8, 10)));
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return "Still up";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function fmtSigned(v: number, digits = 1): string {
  const s = Math.abs(v) < 10 && digits > 0 ? Math.abs(v).toFixed(digits) : Math.round(Math.abs(v)).toLocaleString("en-US");
  return `${v >= 0 ? "+" : "−"}${s}`;
}

/** Most recent non-null value of a field across days (input in chronological order). */
export function lastValue<T>(rows: T[], pick: (r: T) => number | null | undefined): number | null {
  for (let i = rows.length - 1; i >= 0; i--) {
    const v = pick(rows[i]!);
    if (v !== null && v !== undefined && Number.isFinite(v)) return v;
  }
  return null;
}
