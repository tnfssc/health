import { useElementWidth } from "../lib/hooks.ts";
import { fmtShortDate } from "../lib/format.ts";

export type TrendPoint = { date: string; v: number | null };

const GL = 44;
const GR = 12;
const TOP = 14;
const AXIS = 24;

function niceTicks(lo: number, hi: number, count: number): number[] {
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = (n >= 5 ? 10 : n >= 2.5 ? 5 : n >= 1.2 ? 2 : 1) * mag;
  const start = Math.floor(lo / step) * step;
  const out: number[] = [];
  for (let t = start; t <= hi + step * 0.999; t += step) out.push(Number(t.toPrecision(10)));
  return out;
}

function compact(v: number): string {
  const a = Math.abs(v);
  if (a >= 10_000) return `${Math.round(v / 1000)}k`;
  if (a >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (a < 10 && v % 1 !== 0) return v.toFixed(1);
  return String(Math.round(v));
}

/**
 * Single-series daily trend with crosshair. Hover index is lifted so a second,
 * aligned panel (the "compare" metric) can share the same cursor.
 */
export function TrendChart({
  points,
  color,
  height = 240,
  hover,
  onHover,
  onPick,
  avg,
  showAxisDates = true,
  markExtremes,
  label,
}: {
  points: TrendPoint[];
  color: string;
  height?: number;
  hover: number | null;
  onHover: (i: number | null) => void;
  onPick?: (date: string) => void;
  avg?: number | null;
  showAxisDates?: boolean;
  markExtremes?: { maxIdx: number | null; minIdx: number | null };
  label: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const plotW = Math.max(60, width - GL - GR);
  const plotH = height - TOP - (showAxisDates ? AXIS : 8);
  const n = points.length;
  const vals = points.map((p) => p.v).filter((v): v is number => v !== null);
  const lo = vals.length ? Math.min(...vals) : 0;
  const hi = vals.length ? Math.max(...vals) : 1;
  const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.05 || 1;
  const ticks = niceTicks(lo - pad, hi + pad, height > 180 ? 4 : 2);
  const yMin = ticks[0]!;
  const yMax = ticks[ticks.length - 1]!;
  const x = (i: number) => GL + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => TOP + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;
  const base = TOP + plotH;

  // Line segments broken at nulls.
  const segs: Array<Array<{ i: number; v: number }>> = [];
  let cur: Array<{ i: number; v: number }> = [];
  points.forEach((p, i) => {
    if (p.v === null) {
      if (cur.length) segs.push(cur);
      cur = [];
    } else cur.push({ i, v: p.v });
  });
  if (cur.length) segs.push(cur);

  const gid = `tg-${label.replace(/\W/g, "")}`;
  const showDots = n <= 31;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 70))));

  const pickIndex = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    const f = (clientX - r.left - GL) / plotW;
    const i = Math.round(f * (n - 1));
    return Math.min(n - 1, Math.max(0, i));
  };

  const hp = hover !== null ? points[hover] : undefined;

  return (
    <div ref={ref} className="w-full select-none">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full max-w-full touch-pan-y"
        role="img"
        aria-label={`${label} daily trend`}
        onPointerMove={(e) => n && onHover(pickIndex(e.clientX, e.currentTarget))}
        onPointerDown={(e) => n && onHover(pickIndex(e.clientX, e.currentTarget))}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") onHover(null);
        }}
        onDoubleClick={(e) => {
          const p = n ? points[pickIndex(e.clientX, e.currentTarget)] : undefined;
          if (p && p.v !== null) onPick?.(p.date);
        }}
        style={{ cursor: "crosshair" }}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line x1={GL} x2={GL + plotW} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
            <text x={GL - 8} y={y(t)} textAnchor="end" dominantBaseline="central" fontSize={10} className="font-mono" fill="var(--color-faint)">
              {compact(t)}
            </text>
          </g>
        ))}

        {avg !== null && avg !== undefined && (
          <g>
            <line x1={GL} x2={GL + plotW} y1={y(avg)} y2={y(avg)} stroke="var(--color-paper)" strokeOpacity={0.35} strokeDasharray="2 4" />
            <text x={GL + plotW} y={y(avg) - 6} textAnchor="end" fontSize={9.5} letterSpacing="0.08em" className="font-mono" fill="var(--color-muted)">
              AVG
            </text>
          </g>
        )}

        {segs.map((s, k) => {
          const d = s.map((p, j) => `${j ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
          const area = s.length > 1 ? `${d}L${x(s[s.length - 1]!.i).toFixed(1)},${base}L${x(s[0]!.i).toFixed(1)},${base}Z` : "";
          return (
            <g key={k}>
              {area && <path d={area} fill={`url(#${gid})`} />}
              <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          );
        })}

        {showDots &&
          points.map((p, i) =>
            p.v === null ? null : (
              <circle key={p.date} cx={x(i)} cy={y(p.v)} r={hover === i ? 0 : 2.25} fill={color} stroke="var(--color-ink-1)" strokeWidth={1.5} />
            ),
          )}

        {markExtremes &&
          (["maxIdx", "minIdx"] as const).map((k) => {
            const i = markExtremes[k];
            const p = i !== null ? points[i] : undefined;
            if (i === null || !p || p.v === null || i === hover) return null;
            const above = k === "maxIdx";
            return (
              <g key={k} pointerEvents="none">
                <circle cx={x(i)} cy={y(p.v)} r={4} fill="var(--color-ink-1)" stroke={color} strokeWidth={1.5} />
                <text
                  x={Math.min(GL + plotW - 4, Math.max(GL + 4, x(i)))}
                  y={y(p.v) + (above ? -10 : 18)}
                  textAnchor={x(i) > GL + plotW - 30 ? "end" : x(i) < GL + 30 ? "start" : "middle"}
                  fontSize={9.5}
                  letterSpacing="0.08em"
                  className="font-mono"
                  fill="var(--color-muted)"
                >
                  {above ? "PEAK" : "LOW"}
                </text>
              </g>
            );
          })}

        {showAxisDates &&
          points.map((p, i) =>
            i % labelEvery === 0 || i === n - 1 ? (
              i === n - 1 && i % labelEvery !== 0 && i % labelEvery < labelEvery / 2 ? null : (
                <text
                  key={`d-${p.date}`}
                  x={x(i)}
                  y={base + 17}
                  textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
                  fontSize={10}
                  className="font-mono"
                  fill="var(--color-faint)"
                >
                  {fmtShortDate(p.date)}
                </text>
              )
            ) : null,
          )}

        {hp && hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={TOP - 6} y2={base} stroke="var(--color-paper)" strokeOpacity={0.6} />
            {hp.v !== null && (
              <>
                <circle cx={x(hover)} cy={y(hp.v)} r={6.5} fill="var(--color-ink-1)" />
                <circle cx={x(hover)} cy={y(hp.v)} r={4} fill={color} />
              </>
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
