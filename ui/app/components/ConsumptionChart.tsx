import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { seriesRange } from "../utils/periods";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { chartColor } from "../constants/palette";

interface DataPoint {
  timestamp: number;
  value: number;
}

interface ConsumptionChartProps {
  title: string;
  series: DataPoint[];
  /** Unit label ("GiB", "spans") or a currency symbol ("$", "R$") — symbols are prefixed. */
  unit?: string;
  isLoading?: boolean;
  error?: string | null;
  color?: string;
  height?: number;
}

const PAD = { top: 18, right: 16, bottom: 26, left: 52 };

const compact = (v: number): string => {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  if (a >= 100) return v.toFixed(0);
  if (a >= 1) return v.toFixed(1);
  if (a === 0) return "0";
  return v.toFixed(a >= 0.01 ? 2 : 4);
};

/** "$12.3K" for currency symbols, "12.3K GiB" for units. */
function makeFormatter(unit: string) {
  const u = unit.trim();
  // ISO currency code ("USD", "BRL") → proper symbol, compact ("$12.3K", "R$1.2K").
  if (/^[A-Z]{3}$/.test(u)) {
    try {
      const nf = new Intl.NumberFormat("en-US", { style: "currency", currency: u, notation: "compact", maximumFractionDigits: 1 });
      return (v: number) => nf.format(v);
    } catch { /* not a currency code — fall through */ }
  }
  const isCurrency = /^(?:[^\w\s]{1,3}|R\$|US\$)$/.test(u);
  return (v: number) => (isCurrency ? `${unit}${compact(v)}` : unit && unit !== "count" ? `${compact(v)} ${unit}` : compact(v));
}

/** Monotone-ish smooth path (Catmull-Rom → cubic Bézier, tension 0.5, clamped to avoid overshoot). */
function smoothPath(pts: Array<[number, number]>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const lo = Math.min(p1[1], p2[1]);
    const hi = Math.max(p1[1], p2[1]);
    const c1y = Math.min(hi, Math.max(lo, p1[1] + (p2[1] - p0[1]) / 6));
    const c2y = Math.min(hi, Math.max(lo, p2[1] - (p3[1] - p1[1]) / 6));
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => setW(Math.max(200, entries[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const fmtTick = (ts: number, spanMs: number) =>
  spanMs > 2 * 86_400_000
    ? new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : new Date(ts).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

const StatChip: React.FC<{ label: string; value: string; color?: string }> = ({ label, value, color }) => (
  <span style={{ display: "inline-flex", flexDirection: "column", gap: 0, padding: "4px 10px", borderRadius: 10, background: Colors.Background.Container.Neutral.Default }}>
    <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: Colors.Text.Neutral.Subdued }}>{label}</span>
    <span style={{ fontSize: 13, fontWeight: 700, color: color ?? Colors.Text.Neutral.Default }}>{value}</span>
  </span>
);

/**
 * Animated area chart used for every volume / cost trend in the app.
 * Header answers the questions people actually ask — how much in total, what
 * is a normal value, when was the peak, is it going up — and the plot draws
 * itself in, with a crosshair tooltip on hover and a dashed average line.
 */
export const ConsumptionChart: React.FC<ConsumptionChartProps> = ({
  title,
  series,
  unit = "count",
  isLoading,
  error,
  color = chartColor(0),
  height = 200,
}) => {
  const gid = useId().replace(/:/g, "");
  const [boxRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const fmt = useMemo(() => makeFormatter(unit), [unit]);

  const g = useMemo(() => {
    const pts = series.filter((p) => isFinite(p.value));
    if (pts.length === 0) return null;
    const values = pts.map((p) => p.value);
    const total = values.reduce((a, b) => a + b, 0);
    const avg = total / values.length;
    const max = Math.max(...values);
    const peakIdx = values.indexOf(max);
    const half = Math.floor(values.length / 2);
    const first = values.slice(0, half).reduce((a, b) => a + b, 0);
    const second = values.slice(values.length - half).reduce((a, b) => a + b, 0);
    const trend = half > 0 && first > 0 ? ((second - first) / first) * 100 : null;

    const innerW = width - PAD.left - PAD.right;
    const innerH = height - PAD.top - PAD.bottom;
    const yMax = max > 0 ? max * 1.12 : 1;
    const t0 = pts[0].timestamp;
    const t1 = pts[pts.length - 1].timestamp;
    const span = Math.max(1, t1 - t0);
    const x = (ts: number) => PAD.left + (pts.length === 1 ? innerW / 2 : ((ts - t0) / span) * innerW);
    const y = (v: number) => PAD.top + innerH - (v / yMax) * innerH;
    const coords = pts.map((p) => [x(p.timestamp), y(p.value)] as [number, number]);
    const line = smoothPath(coords);
    const area = `${line} L${coords[coords.length - 1][0]},${PAD.top + innerH} L${coords[0][0]},${PAD.top + innerH} Z`;
    const yTicks = [0, 0.5, 1].map((f) => ({ v: yMax * f, y: y(yMax * f) }));
    const nX = Math.min(5, pts.length);
    const xTicks = Array.from({ length: nX }, (_, i) => pts[Math.round((i * (pts.length - 1)) / Math.max(1, nX - 1))]);
    return { pts, coords, line, area, total, avg, max, peakIdx, trend, yTicks, xTicks, x, y, innerH, span };
  }, [series, width, height]);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!g) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    let best = 0;
    for (let i = 1; i < g.coords.length; i++) if (Math.abs(g.coords[i][0] - mx) < Math.abs(g.coords[best][0] - mx)) best = i;
    setHover(best);
  };

  const trendColor =
    g?.trend == null ? Colors.Text.Neutral.Subdued : g.trend > 2 ? Colors.Text.Warning.Default : g.trend < -2 ? Colors.Text.Success.Default : Colors.Text.Neutral.Subdued;
  const placeholder = (msg: string) => (
    <Flex alignItems="center" justifyContent="center" style={{ height }}>
      <Text className={isLoading ? "cc-pulse" : undefined} style={{ color: Colors.Text.Neutral.Subdued }}>{msg}</Text>
    </Flex>
  );

  return (
    <div
      className="cc-fade-in"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: 16,
        borderRadius: 16,
        background: Colors.Background.Surface.Default,
        border: `1px solid ${Colors.Border.Neutral.Default}`,
        minWidth: 0,
      }}
    >
      <Flex justifyContent="space-between" alignItems="flex-start" gap={12} flexWrap="wrap">
        <Flex flexDirection="column" gap={2}>
          <Text textStyle="base-emphasized">{title}</Text>
          {g && <span style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.15 }}>{fmt(g.total)}</span>}
          {g && <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>total · {seriesRange(g.pts) ?? "selected period"}</Text>}
        </Flex>
        {g && (
          <Flex gap={6} flexWrap="wrap">
            <StatChip label="Avg / point" value={fmt(g.avg)} />
            <StatChip label="Peak" value={fmt(g.max)} />
            <StatChip
              label="Trend"
              value={g.trend == null ? "—" : `${g.trend > 2 ? "▲" : g.trend < -2 ? "▼" : "＝"} ${g.trend > 0 ? "+" : ""}${g.trend.toFixed(1)}%`}
              color={trendColor}
            />
          </Flex>
        )}
      </Flex>

      <div ref={boxRef} style={{ position: "relative", width: "100%" }}>
        {isLoading ? placeholder("Loading data…")
          : error || !g ? placeholder("No data available")
          : (
            <>
              <svg
                width={width}
                height={height}
                style={{ display: "block", overflow: "visible" }}
                onMouseMove={onMove}
                onMouseLeave={() => setHover(null)}
                role="img"
                aria-label={`${title}: total ${fmt(g.total)}`}
              >
                <defs>
                  <linearGradient id={`a${gid}`} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.42} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>

                {/* grid + y labels */}
                {g.yTicks.map((tk) => (
                  <g key={tk.v}>
                    <line x1={PAD.left} x2={width - PAD.right} y1={tk.y} y2={tk.y} stroke={Colors.Border.Neutral.Default} strokeDasharray="2 4" />
                    <text x={PAD.left - 8} y={tk.y + 4} textAnchor="end" fontSize={10.5} fill={Colors.Text.Neutral.Subdued}>{fmt(tk.v)}</text>
                  </g>
                ))}
                {/* x labels */}
                {g.xTicks.map((p, i) => (
                  <text key={`${p.timestamp}-${i}`} x={g.x(p.timestamp)} y={height - 6} textAnchor={i === 0 ? "start" : i === g.xTicks.length - 1 ? "end" : "middle"} fontSize={10.5} fill={Colors.Text.Neutral.Subdued}>
                    {fmtTick(p.timestamp, g.span)}
                  </text>
                ))}

                <path key={`area-${g.line.length}`} d={g.area} fill={`url(#a${gid})`} className="cc-area-in" />
                <path key={`line-${g.line.length}`} d={g.line} fill="none" stroke={color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="cc-draw" />

                {/* average */}
                <line x1={PAD.left} x2={width - PAD.right} y1={g.y(g.avg)} y2={g.y(g.avg)} stroke={color} strokeOpacity={0.55} strokeDasharray="5 5" />
                <text x={width - PAD.right} y={g.y(g.avg) - 5} textAnchor="end" fontSize={10} fontWeight={600} fill={color}>avg</text>

                {/* peak marker */}
                <circle cx={g.coords[g.peakIdx][0]} cy={g.coords[g.peakIdx][1]} r={4} fill={color} stroke={Colors.Background.Surface.Default} strokeWidth={2} />
                <circle cx={g.coords[g.peakIdx][0]} cy={g.coords[g.peakIdx][1]} r={9} fill={color} opacity={0.18} className="cc-pulse" />

                {/* hover crosshair */}
                {hover !== null && (
                  <g pointerEvents="none">
                    <line x1={g.coords[hover][0]} x2={g.coords[hover][0]} y1={PAD.top} y2={PAD.top + g.innerH} stroke={Colors.Text.Neutral.Subdued} strokeDasharray="3 3" />
                    <circle cx={g.coords[hover][0]} cy={g.coords[hover][1]} r={5} fill={color} stroke={Colors.Background.Surface.Default} strokeWidth={2} />
                  </g>
                )}
              </svg>

              {hover !== null && (
                <div
                  style={{
                    position: "absolute",
                    left: Math.min(Math.max(g.coords[hover][0] - 70, 0), width - 150),
                    top: Math.max(0, g.coords[hover][1] - 62),
                    width: 140,
                    pointerEvents: "none",
                    borderRadius: 10,
                    padding: "6px 10px",
                    background: Colors.Background.Surface.Default,
                    border: `1px solid ${Colors.Border.Neutral.Default}`,
                    boxShadow: "0 8px 24px rgba(0,0,0,.2)",
                  }}
                >
                  <div style={{ fontSize: 11, color: Colors.Text.Neutral.Subdued }}>
                    {new Date(g.pts[hover].timestamp).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{fmt(g.pts[hover].value)}</div>
                  <div style={{ fontSize: 11, color: g.pts[hover].value >= g.avg ? Colors.Text.Warning.Default : Colors.Text.Success.Default }}>
                    {g.avg > 0 ? `${g.pts[hover].value >= g.avg ? "+" : ""}${(((g.pts[hover].value - g.avg) / g.avg) * 100).toFixed(0)}% vs avg` : ""}
                  </div>
                </div>
              )}
            </>
          )}
      </div>
    </div>
  );
};
