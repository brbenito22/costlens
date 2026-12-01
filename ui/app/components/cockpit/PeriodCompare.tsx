import React, { useMemo, useState } from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { TextInput } from "@dynatrace/strato-components-preview/forms";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useCurrency } from "../../context/CurrencyContext";
import { usePeriodComparison, type ComparisonMode, type ComparisonRow, type DayPair } from "../../hooks/usePeriodComparison";
import { DOMAIN_LABEL } from "../../utils/costSignals";
import { useLang } from "../../context/LanguageContext";
import { CARD_RADIUS, DOMAIN_COLOR, SEVERITY_STYLE } from "./theme";
import { STATUS_COLORS } from "../../constants/palette";
import { useWidth } from "../ConsumptionChart";

// Chart status colors are tuned to stay bright on dark AND light themes.
const UP = { ...SEVERITY_STYLE.warning, border: STATUS_COLORS.critical };
const DOWN = { ...SEVERITY_STYLE.positive, border: STATUS_COLORS.ideal };
const FLAT_PCT = 2;

const direction = (r: { pct: number | null; isNew: boolean; diff: number }) =>
  r.isNew ? "up" : r.pct === null ? (r.diff > 0 ? "up" : r.diff < 0 ? "down" : "flat") : r.pct > FLAT_PCT ? "up" : r.pct < -FLAT_PCT ? "down" : "flat";

export const DeltaBadge: React.FC<{ pct: number | null; isNew?: boolean; diff?: number; big?: boolean }> = ({ pct, isNew = false, diff = 0, big }) => {
  const dir = direction({ pct, isNew, diff });
  const st = dir === "up" ? UP : dir === "down" ? DOWN : null;
  const text = isNew ? "NEW" : pct === null ? "—" : `${dir === "up" ? "▲" : dir === "down" ? "▼" : "＝"} ${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        fontSize: big ? 15 : 12,
        fontWeight: 700,
        borderRadius: 999,
        padding: big ? "4px 12px" : "3px 9px",
        color: st?.fg ?? Colors.Text.Neutral.Subdued,
        background: st?.bg ?? Colors.Background.Container.Neutral.Default,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </span>
  );
};

/**
 * Day-by-day grouped bars: this week's day next to the same weekday last week.
 * Growing bars animate in; the taller-than-last-week days get a warm color.
 */
export const WeekdayBars: React.FC<{ days: DayPair[]; color?: string; height?: number }> = ({ days, color = Colors.Border.Primary.Accent, height = 150 }) => {
  const { money } = useCurrency();
  const [hover, setHover] = useState<number | null>(null);
  const [boxRef, W] = useWidth<HTMLDivElement>();
  const max = Math.max(...days.flatMap((d) => [d.current, d.previous]), 0.0001);
  const H = height;
  const bottom = H - 22;
  const slot = W / Math.max(1, days.length);
  const bw = Math.min(26, slot * 0.28);

  return (
    <div ref={boxRef} style={{ position: "relative", minWidth: 0 }}>
      <svg width={W} height={H} style={{ display: "block", overflow: "visible" }}>
        <line x1={0} x2={W} y1={bottom} y2={bottom} stroke={Colors.Border.Neutral.Default} />
        {days.map((d, i) => {
          const cx = slot * i + slot / 2;
          const hp = (d.previous / max) * (bottom - 10);
          const hc = (d.current / max) * (bottom - 10);
          const up = d.current > d.previous * 1.02;
          const down = d.current < d.previous * 0.98;
          return (
            <g key={`${d.label}-${i}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: "default" }}>
              <rect x={slot * i} y={0} width={slot} height={H} fill="transparent" />
              <rect className="cc-grow" style={{ animationDelay: `${i * 40}ms` }} x={cx - bw - 2} y={bottom - hp} width={bw} height={Math.max(hp, 1)} rx={5} fill={Colors.Border.Neutral.Accent} opacity={0.45} />
              <rect className="cc-grow" style={{ animationDelay: `${i * 40 + 80}ms` }} x={cx + 2} y={bottom - hc} width={bw} height={Math.max(hc, 1)} rx={5} fill={up ? UP.border : down ? DOWN.border : color} />
              <text x={cx} y={H - 6} textAnchor="middle" fontSize={11} fill={hover === i ? Colors.Text.Neutral.Default : Colors.Text.Neutral.Subdued} fontWeight={hover === i ? 700 : 400}>
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      {hover !== null && days[hover] && (
        <div
          style={{
            position: "absolute",
            left: `calc(${((hover + 0.5) / days.length) * 100}% - 80px)`,
            top: -8,
            width: 160,
            pointerEvents: "none",
            borderRadius: 10,
            padding: "6px 10px",
            background: Colors.Background.Surface.Default,
            border: `1px solid ${Colors.Border.Neutral.Default}`,
            boxShadow: "0 8px 24px rgba(0,0,0,.2)",
            fontSize: 12,
          }}
        >
          <div style={{ fontWeight: 700 }}>{days[hover].label}</div>
          <div>This week: <strong>{money(days[hover].current)}</strong></div>
          <div style={{ color: Colors.Text.Neutral.Subdued }}>Last week: {money(days[hover].previous)}</div>
        </div>
      )}
      <Flex gap={12} flexWrap="wrap" style={{ marginTop: 6 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: Colors.Border.Neutral.Accent, opacity: 0.45 }} /> Last week
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: color }} /> This week
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: UP.border }}>■ higher</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: DOWN.border }}>■ lower</span>
      </Flex>
    </div>
  );
};

/** One capability row: previous ○──→● current on a shared scale, plus the change. */
const DumbbellRow: React.FC<{ r: ComparisonRow; max: number; onOpen: (cap: string) => void }> = ({ r, max, onOpen }) => {
  const { money } = useCurrency();
  const { t } = useLang();
  const dir = direction(r);
  const st = dir === "up" ? UP : dir === "down" ? DOWN : null;
  // Scaled per row: the bar shows THIS capability's change, so a small item
  // moving +40% reads as clearly as a big one (absolute size is in the Cost column).
  const rowMax = Math.max(r.current, r.previous, 0.0001) * 1.08;
  void max;
  const pPrev = (r.previous / rowMax) * 100;
  const pCur = (r.current / rowMax) * 100;
  const lo = Math.min(pPrev, pCur);
  const hi = Math.max(pPrev, pCur);
  return (
    <div
      className="cc-row"
      role="button"
      tabIndex={0}
      onClick={() => onOpen(r.capability)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onOpen(r.capability); }}
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(150px, 1.3fr) minmax(110px, 1.6fr) minmax(90px, 0.7fr) minmax(96px, 0.7fr)",
        gap: 16,
        alignItems: "center",
        padding: "10px 16px",
        borderTop: `1px solid ${Colors.Border.Neutral.Default}`,
        cursor: "pointer",
      }}
    >
      <Flex alignItems="center" gap={12} style={{ minWidth: 0 }}>
        <span style={{ width: 10, height: 10, borderRadius: 3, background: DOMAIN_COLOR[r.domain], flexShrink: 0 }} />
        <Flex flexDirection="column" gap={0} style={{ minWidth: 0 }}>
          <Text textStyle="base-emphasized" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.capability}</Text>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{t(DOMAIN_LABEL[r.domain])}</Text>
        </Flex>
      </Flex>

      <div style={{ position: "relative", height: 22 }} title={`Before ${money(r.previous)} → now ${money(r.current)}`}>
        <div style={{ position: "absolute", top: 10, left: 0, right: 0, height: 2, borderRadius: 2, background: Colors.Background.Container.Neutral.Default }} />
        <div
          className="cc-grow-x"
          style={{ position: "absolute", top: 8, left: `${lo}%`, width: `${Math.max(hi - lo, 0.5)}%`, height: 6, borderRadius: 999, background: st?.border ?? Colors.Border.Neutral.Accent, opacity: 0.85 }}
        />
        <span style={{ position: "absolute", top: 4, left: `calc(${pPrev}% - 7px)`, width: 14, height: 14, borderRadius: 999, border: `2px solid ${Colors.Border.Neutral.Accent}`, background: Colors.Background.Surface.Default }} />
        <span style={{ position: "absolute", top: 3, left: `calc(${pCur}% - 8px)`, width: 16, height: 16, borderRadius: 999, background: st?.border ?? Colors.Border.Primary.Accent, boxShadow: `0 0 0 4px ${st?.bg ?? "transparent"}` }} />
      </div>

      <Flex flexDirection="column" gap={0} style={{ textAlign: "right" }}>
        <Text textStyle="base-emphasized">{money(r.current)}</Text>
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>was {money(r.previous)}</Text>
      </Flex>
      <Flex flexDirection="column" alignItems="flex-end" gap={2}>
        <DeltaBadge pct={r.pct} isNew={r.isNew} diff={r.diff} />
        <Text textStyle="small" style={{ color: st?.fg ?? Colors.Text.Neutral.Subdued }}>
          {r.diff >= 0 ? "+" : "−"}{money(Math.abs(r.diff))}
        </Text>
      </Flex>
    </div>
  );
};

const pill = (active: boolean): React.CSSProperties => ({
  border: `1px solid ${active ? Colors.Border.Primary.Accent : Colors.Border.Neutral.Default}`,
  background: active ? Colors.Background.Container.Primary.Default : "transparent",
  color: Colors.Text.Neutral.Default,
  borderRadius: 999,
  padding: "6px 14px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  transition: "all .12s ease",
});

type Sort = "change" | "cost" | "pct";

/**
 * "Did it go up or down?" — replaces the capability boxes. A header with the
 * total for both windows, day-by-day bars (week mode), then one dumbbell row
 * per capability: hollow dot = before, solid dot = now, red bar = grew,
 * green bar = fell. Sorted by the biggest money change by default.
 */
export const PeriodCompare: React.FC<{ onOpenCapability: (cap: string) => void }> = ({ onOpenCapability }) => {
  const { money } = useCurrency();
  const [mode, setMode] = useState<ComparisonMode>("week");
  const [sort, setSort] = useState<Sort>("change");
  const [query, setQuery] = useState("");
  const c = usePeriodComparison(mode);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = c.rows.filter((r) => !q || r.capability.toLowerCase().includes(q));
    const key = (r: ComparisonRow) => (sort === "change" ? Math.abs(r.diff) : sort === "cost" ? r.current : r.isNew ? Infinity : r.pct ?? -Infinity);
    return list.sort((a, b) => key(b) - key(a));
  }, [c.rows, sort, query]);
  const max = Math.max(...c.rows.flatMap((r) => [r.current, r.previous]), 0.0001);
  const ups = c.rows.filter((r) => direction(r) === "up").length;
  const downs = c.rows.filter((r) => direction(r) === "down").length;
  const totalDiff = c.totalCurrent - c.totalPrevious;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Flex justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={12}>
        <Flex flexDirection="column" gap={2}>
          <Heading level={4} style={{ margin: 0 }}>What went up, what went down</Heading>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
            {c.currentLabel} vs {c.previousLabel.toLowerCase()}{mode === "week" ? " — complete days only (today is excluded)" : ""}. Click a row for the full detail.
          </Text>
        </Flex>
        <Flex gap={6}>
          <button type="button" style={pill(mode === "week")} onClick={() => setMode("week")}>This week vs last week</button>
          <button type="button" style={pill(mode === "month")} onClick={() => setMode("month")}>30 days vs previous 30</button>
        </Flex>
      </Flex>

      {/* Summary strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: mode === "week" ? "repeat(auto-fit, minmax(280px, 1fr))" : "1fr",
          gap: 16,
          borderRadius: CARD_RADIUS,
          border: `1px solid ${Colors.Border.Neutral.Default}`,
          background: Colors.Background.Surface.Default,
          padding: 18,
        }}
      >
        <Flex flexDirection="column" gap={8} justifyContent="center">
          <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            {mode === "week" ? "This week" : "Last 30 days"}
          </Text>
          <Flex alignItems="baseline" gap={12} flexWrap="wrap">
            <span style={{ fontSize: 30, fontWeight: 700, lineHeight: 1 }}>{c.isLoading ? "…" : money(c.totalCurrent)}</span>
            {!c.isLoading && <DeltaBadge pct={c.totalPct} diff={totalDiff} big />}
          </Flex>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
            {mode === "week" ? "Last week" : "Previous 30 days"}: {money(c.totalPrevious)} · {totalDiff >= 0 ? "+" : "−"}{money(Math.abs(totalDiff))}
          </Text>
          <Flex gap={8}>
            <span style={{ fontSize: 12, fontWeight: 700, color: UP.fg, background: UP.bg, borderRadius: 999, padding: "3px 10px" }}>▲ {ups} up</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: DOWN.fg, background: DOWN.bg, borderRadius: 999, padding: "3px 10px" }}>▼ {downs} down</span>
          </Flex>
        </Flex>
        {mode === "week" && !c.isLoading && c.days.length > 0 && <WeekdayBars days={c.days} />}
      </div>

      {/* Controls */}
      <Flex gap={12} alignItems="center" flexWrap="wrap">
        <div style={{ width: 260 }}>
          <TextInput value={query} onChange={(v: string) => setQuery(v)} placeholder="Search capability…" />
        </div>
        <span style={{ flex: 1 }} />
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>Sort:</Text>
        <button type="button" style={pill(sort === "change")} onClick={() => setSort("change")}>Biggest change</button>
        <button type="button" style={pill(sort === "pct")} onClick={() => setSort("pct")}>Biggest %</button>
        <button type="button" style={pill(sort === "cost")} onClick={() => setSort("cost")}>Highest cost</button>
      </Flex>

      <div style={{ borderRadius: CARD_RADIUS, border: `1px solid ${Colors.Border.Neutral.Default}`, overflowX: "auto", background: Colors.Background.Surface.Default }}>
      <div style={{ minWidth: 560 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(150px, 1.3fr) minmax(110px, 1.6fr) minmax(90px, 0.7fr) minmax(96px, 0.7fr)",
            gap: 16,
            padding: "10px 16px",
            background: Colors.Background.Container.Neutral.Subdued,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            color: Colors.Text.Neutral.Subdued,
          }}
        >
          <span>Capability</span>
          <span>○ before → ● now</span>
          <span style={{ textAlign: "right" }}>Cost</span>
          <span style={{ textAlign: "right" }}>Change</span>
        </div>
        {c.isLoading && <div style={{ padding: 20 }}><Text className="cc-pulse">Loading…</Text></div>}
        {!c.isLoading && rows.length === 0 && <div style={{ padding: 20 }}><Text style={{ color: Colors.Text.Neutral.Subdued }}>No billed capabilities in these windows.</Text></div>}
        {!c.isLoading && rows.map((r) => <DumbbellRow key={r.capability} r={r} max={max} onOpen={onOpenCapability} />)}
      </div>
      </div>
    </div>
  );
};
