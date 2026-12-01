import React, { useMemo, useRef, useState } from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useCurrency } from "../../context/CurrencyContext";
import { useLang } from "../../context/LanguageContext";
import { fmtDelta } from "../../utils/format";
import type { CostRow } from "../../hooks/useCostModel";
import { DOMAIN_LABEL, DOMAIN_ORDER, capabilitySeverity, type CostDomain, type CostSignal } from "../../utils/costSignals";
import { DOMAIN_COLOR, SEVERITY_STYLE, CARD_RADIUS } from "./theme";

interface CostFlowProps {
  rows: CostRow[];
  total: number;
  signals: CostSignal[];
  isLoading: boolean;
  onOpenCapability: (capability: string) => void;
  /** Max individual capability nodes; the rest merge into one "others" node. */
  maxNodes?: number;
}

const W = 980;
const X_TOTAL = 150;
const X_DOMAIN = 440;
const X_CAP = 720;
const NODE_W = 14;
const PAD = 10;
const TOP = 16;
const MIN_H = 3;
const CAP_SLOT = 40; // min vertical room per capability (2 label lines)
const DOM_SLOT = 30;
const BAND_PX = 380; // px the whole bill spans before slot padding

interface Node { id: string; y: number; h: number; value: number }
interface Link {
  id: string;
  from: "total" | CostDomain;
  to: string; // domain or capability node id
  value: number;
  y0: number; y1: number; // top edges at source / target
  h: number;
  x0: number; x1: number;
  color: string;
  domain: CostDomain;
  cap?: string;
  fast?: boolean;
}

const band = (l: Link) => {
  const xm = (l.x0 + l.x1) / 2;
  return `M${l.x0},${l.y0} C${xm},${l.y0} ${xm},${l.y1} ${l.x1},${l.y1} L${l.x1},${l.y1 + l.h} C${xm},${l.y1 + l.h} ${xm},${l.y0 + l.h} ${l.x0},${l.y0 + l.h} Z`;
};
const centerLine = (l: Link) => {
  const xm = (l.x0 + l.x1) / 2;
  const a = l.y0 + l.h / 2;
  const b = l.y1 + l.h / 2;
  return `M${l.x0},${a} C${xm},${a} ${xm},${b} ${l.x1},${b}`;
};
const short = (s: string, n = 34) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * "Follow the money" diagram — a Sankey from the total bill, through the
 * business domain, into each capability. Band width = cost. Animated dashes
 * travel along each band (faster where cost is growing) so the eye follows
 * where the money is going. Hover isolates a path; click opens the detail.
 */
export const CostFlow: React.FC<CostFlowProps> = ({ rows, total, signals, isLoading, onOpenCapability, maxNodes = 9 }) => {
  const { money } = useCurrency();
  const { t } = useLang();
  const [hover, setHover] = useState<{ kind: "cap" | "domain"; id: string } | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; row?: CostRow; domain?: CostDomain; value: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const othersLabel = t("cockpit.flow.others");

  const g = useMemo(() => {
    const priced = rows.filter((r) => r.cost > 0);
    const sum = priced.reduce((s, r) => s + r.cost, 0) || 1;
    // Individual nodes only for the biggest capabilities (≥ 1% of the bill);
    // the long tail is merged into ONE "others" node per domain, placed right
    // under that domain's capabilities — so no band ever crosses the diagram.
    const big = priced.filter((r, i) => i < maxNodes && r.cost / sum >= 0.01);
    const bigSet = new Set(big.map((r) => r.capability));
    // A domain whose tail is a single capability shows it by name, not as "Others (1)".
    const tailCount = new Map<CostDomain, number>();
    for (const r of priced) if (!bigSet.has(r.capability)) tailCount.set(r.domain, (tailCount.get(r.domain) ?? 0) + 1);
    const shown = priced.filter((r) => bigSet.has(r.capability) || tailCount.get(r.domain) === 1);
    const shownSet = new Set(shown.map((r) => r.capability));
    const rest = priced.filter((r) => !shownSet.has(r.capability));

    const domVal = new Map<CostDomain, number>();
    for (const r of priced) domVal.set(r.domain, (domVal.get(r.domain) ?? 0) + r.cost);
    const domains = DOMAIN_ORDER.filter((d) => (domVal.get(d) ?? 0) > 0).map((d) => ({ id: d as string, value: domVal.get(d)! }));

    const othersCount = new Map<string, number>();
    const othersDomain = new Map<string, CostDomain>();
    const capItems: Array<{ id: string; value: number }> = [];
    for (const d of DOMAIN_ORDER) {
      for (const r of shown.filter((x) => x.domain === d)) capItems.push({ id: r.capability, value: r.cost });
      const tail = rest.filter((x) => x.domain === d);
      if (tail.length) {
        const id = `__others__:${d}`;
        othersCount.set(id, tail.length);
        othersDomain.set(id, d);
        capItems.push({ id, value: tail.reduce((s, x) => s + x.cost, 0) });
      }
    }

    // Proportional heights + a minimum SLOT per node so labels never overlap.
    const scale = BAND_PX / sum;
    const placeColumn = (items: Array<{ id: string; value: number }>, slotMin: number) => {
      let y = 0;
      const nodes: Node[] = items.map((it) => {
        const h = Math.max(MIN_H, it.value * scale);
        const slot = Math.max(h, slotMin);
        const node = { id: it.id, y: y + (slot - h) / 2, h, value: it.value };
        y += slot + PAD;
        return node;
      });
      return { nodes, height: Math.max(0, y - PAD) };
    };
    const capCol = placeColumn(capItems, CAP_SLOT);
    const domCol = placeColumn(domains, DOM_SLOT);
    const totalH = sum * scale;
    const H = Math.max(capCol.height, domCol.height, totalH) + TOP * 2;
    const shift = (col: { nodes: Node[]; height: number }) =>
      col.nodes.map((n) => ({ ...n, y: n.y + TOP + (H - TOP * 2 - col.height) / 2 }));
    const capNodes = shift(capCol);
    const domNodes = shift(domCol);
    const totalNode: Node = { id: "total", y: (H - totalH) / 2, h: totalH, value: sum };

    const links: Link[] = [];
    let ty = totalNode.y;
    for (const dn of domNodes) {
      const d = dn.id as CostDomain;
      const h = (dn.value / sum) * totalNode.h;
      links.push({ id: `t-${d}`, from: "total", to: d, value: dn.value, y0: ty, y1: dn.y, h, x0: X_TOTAL + NODE_W, x1: X_DOMAIN, color: DOMAIN_COLOR[d], domain: d });
      ty += h;
    }
    const domCursor = new Map(domNodes.map((n) => [n.id, n.y]));
    const capCursor = new Map(capNodes.map((n) => [n.id, n.y]));
    const capNodeById = new Map(capNodes.map((n) => [n.id, n]));
    const domNodeById = new Map(domNodes.map((n) => [n.id, n]));
    const growing = (r: CostRow) => r.isNew || (r.deltaPct !== null && r.deltaPct >= 15);
    for (const d of DOMAIN_ORDER) {
      const members = [
        ...shown.filter((x) => x.domain === d).map((r) => ({ r, target: r.capability })),
        ...rest.filter((x) => x.domain === d).map((r) => ({ r, target: `__others__:${d}` })),
      ];
      for (const { r, target } of members) {
        const dn = domNodeById.get(d);
        const cn = capNodeById.get(target);
        if (!dn || !cn) continue;
        const hSrc = (r.cost / dn.value) * dn.h;
        const hDst = (r.cost / cn.value) * cn.h;
        const y0 = domCursor.get(d)!;
        const y1 = capCursor.get(target)!;
        links.push({
          id: `${d}-${r.capability}`, from: d, to: target, value: r.cost,
          y0, y1, h: Math.min(hSrc, hDst), x0: X_DOMAIN + NODE_W, x1: X_CAP, color: DOMAIN_COLOR[d], domain: d,
          cap: shownSet.has(r.capability) ? r.capability : undefined, fast: growing(r),
        });
        domCursor.set(d, y0 + hSrc);
        capCursor.set(target, y1 + hDst);
      }
    }

    return { H, totalNode, domNodes, capNodes, links, othersCount, othersDomain, sum, rowsById: new Map(shown.map((r) => [r.capability, r])) };
  }, [rows, maxNodes]);

  const isActive = (l: Link) => {
    if (!hover) return true;
    if (hover.kind === "domain") return l.domain === hover.id;
    const r = g.rowsById.get(hover.id);
    if (!r) return l.to === hover.id;
    return l.cap === hover.id || (l.from === "total" && l.to === r.domain);
  };

  const moveTip = (e: React.MouseEvent, payload: Omit<NonNullable<typeof tip>, "x" | "y">) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;
    setTip({ x: e.clientX - box.left, y: e.clientY - box.top, ...payload });
  };
  const clear = () => { setHover(null); setTip(null); };

  if (!isLoading && rows.length === 0) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <Flex justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={8}>
        <Flex flexDirection="column" gap={2}>
          <Heading level={4} style={{ margin: 0 }}>{t("cockpit.flow.title")}</Heading>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{t("cockpit.flow.subtitle")}</Text>
        </Flex>
        <Flex gap={12} flexWrap="wrap">
          {DOMAIN_ORDER.filter((d) => g.domNodes.some((n) => n.id === d)).map((d) => (
            <span
              key={d}
              onMouseEnter={() => setHover({ kind: "domain", id: d })}
              onMouseLeave={clear}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: Colors.Text.Neutral.Default, cursor: "default" }}
            >
              <span style={{ width: 10, height: 10, borderRadius: 3, background: DOMAIN_COLOR[d] }} />
              {t(DOMAIN_LABEL[d])}
            </span>
          ))}
        </Flex>
      </Flex>

      <div
        ref={boxRef}
        style={{
          position: "relative",
          borderRadius: CARD_RADIUS,
          border: `1px solid ${Colors.Border.Neutral.Default}`,
          background: Colors.Background.Surface.Default,
          padding: "8px 4px",
          overflowX: "auto",
        }}
        onMouseLeave={clear}
      >
        {isLoading ? (
          <div style={{ height: 300, display: "grid", placeItems: "center" }}>
            <Text className="cc-pulse" style={{ color: Colors.Text.Neutral.Subdued }}>{t("cockpit.loading")}</Text>
          </div>
        ) : (
          <svg viewBox={`0 0 ${W} ${g.H}`} width="100%" style={{ minWidth: 760, display: "block" }} role="img" aria-label={t("cockpit.flow.title")}>
            {/* Bands */}
            {g.links.map((l) => (
              <path
                key={l.id}
                d={band(l)}
                fill={l.color}
                opacity={isActive(l) ? 0.32 : 0.06}
                style={{ transition: "opacity .18s ease", cursor: l.cap ? "pointer" : "default" }}
                onMouseMove={(e) => {
                  if (l.cap) { setHover({ kind: "cap", id: l.cap }); moveTip(e, { row: g.rowsById.get(l.cap), value: l.value }); }
                  else { setHover({ kind: "domain", id: l.domain }); moveTip(e, { domain: l.domain, value: l.value }); }
                }}
                onClick={() => l.cap && onOpenCapability(l.cap)}
              />
            ))}
            {/* Animated money flow */}
            {g.links.map((l) => (
              <path
                key={`f-${l.id}`}
                d={centerLine(l)}
                className={`cc-flow-line ${l.fast ? "cc-fast" : ""}`}
                fill="none"
                stroke={l.color}
                strokeWidth={Math.max(1.2, Math.min(l.h * 0.28, 4))}
                strokeDasharray="3 17"
                strokeLinecap="round"
                opacity={isActive(l) ? 0.95 : 0.1}
                pointerEvents="none"
              />
            ))}

            {/* Total node */}
            <rect x={X_TOTAL} y={g.totalNode.y} width={NODE_W} height={g.totalNode.h} rx={5} fill={Colors.Border.Primary.Accent} />
            <text x={X_TOTAL - 12} y={g.totalNode.y + g.totalNode.h / 2 - 8} textAnchor="end" fontSize={12} fill={Colors.Text.Neutral.Subdued}>
              {t("cockpit.flow.total")}
            </text>
            <text x={X_TOTAL - 12} y={g.totalNode.y + g.totalNode.h / 2 + 12} textAnchor="end" fontSize={17} fontWeight={700} fill={Colors.Text.Neutral.Default}>
              {money(g.sum, 0)}
            </text>

            {/* Domain nodes */}
            {g.domNodes.map((n) => {
              const d = n.id as CostDomain;
              return (
                <g
                  key={n.id}
                  onMouseEnter={(e) => { setHover({ kind: "domain", id: d }); moveTip(e, { domain: d, value: n.value }); }}
                  onMouseMove={(e) => moveTip(e, { domain: d, value: n.value })}
                  style={{ cursor: "default" }}
                >
                  <rect x={X_DOMAIN} y={n.y} width={NODE_W} height={n.h} rx={5} fill={DOMAIN_COLOR[d]} />
                  <text
                    x={X_DOMAIN - 10}
                    y={n.y + n.h / 2 + 4}
                    textAnchor="end"
                    fontSize={12}
                    fontWeight={600}
                    fill={Colors.Text.Neutral.Default}
                    stroke={Colors.Background.Surface.Default}
                    strokeWidth={4}
                    paintOrder="stroke"
                  >
                    {t(DOMAIN_LABEL[d])} · {(() => { const p = (n.value / g.sum) * 100; return p < 1 ? p.toFixed(1) : p.toFixed(0); })()}%
                  </text>
                </g>
              );
            })}

            {/* Capability nodes */}
            {g.capNodes.map((n) => {
              const isOthers = g.othersCount.has(n.id);
              const r = g.rowsById.get(n.id);
              const sev = r ? capabilitySeverity(signals, r.capability) : null;
              const st = sev && sev !== "info" ? SEVERITY_STYLE[sev] : null;
              const od = g.othersDomain.get(n.id);
              const color = r ? DOMAIN_COLOR[r.domain] : od ? DOMAIN_COLOR[od] : Colors.Border.Neutral.Accent;
              const label = isOthers ? `${othersLabel} (${g.othersCount.get(n.id)})` : short(n.id);
              const dim = hover && !(hover.kind === "cap" ? hover.id === n.id : (r?.domain ?? od) === hover.id);
              return (
                <g
                  key={n.id}
                  opacity={dim ? 0.35 : 1}
                  style={{ cursor: r ? "pointer" : "default", transition: "opacity .18s ease" }}
                  onMouseEnter={(e) => { if (r) { setHover({ kind: "cap", id: n.id }); moveTip(e, { row: r, value: n.value }); } }}
                  onMouseMove={(e) => r && moveTip(e, { row: r, value: n.value })}
                  onClick={() => r && onOpenCapability(r.capability)}
                >
                  <rect x={X_CAP - 2} y={n.y - 2} width={W - X_CAP - 2} height={n.h + 4} fill="transparent" />
                  <rect x={X_CAP} y={n.y} width={NODE_W} height={n.h} rx={5} fill={color} stroke={st?.border} strokeWidth={st ? 2 : 0} />
                  <text x={X_CAP + NODE_W + 10} y={n.y + n.h / 2 - 2} fontSize={12.5} fontWeight={600} fill={Colors.Text.Neutral.Default}>
                    {label}
                    {st && <tspan dx={6} fill={st.fg} fontSize={11}>{st.glyph}</tspan>}
                  </text>
                  <text x={X_CAP + NODE_W + 10} y={n.y + n.h / 2 + 13} fontSize={11.5} fill={Colors.Text.Neutral.Subdued}>
                    {money(n.value)} · {((n.value / g.sum) * 100).toFixed(1)}%
                    {r && (r.isNew || r.deltaPct !== null) && (
                      <tspan dx={6} fill={r.isNew || (r.deltaPct ?? 0) > 0.5 ? Colors.Text.Warning.Default : Colors.Text.Success.Default}>
                        {r.isNew ? t("delta.new") : fmtDelta(r.deltaPct)}
                      </tspan>
                    )}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {tip && (
          <div
            style={{
              position: "absolute",
              left: Math.min(tip.x + 14, (boxRef.current?.clientWidth ?? 600) - 250),
              top: tip.y + 14,
              width: 236,
              pointerEvents: "none",
              borderRadius: 12,
              padding: "10px 12px",
              background: Colors.Background.Surface.Default,
              border: `1px solid ${Colors.Border.Neutral.Default}`,
              boxShadow: "0 12px 32px rgba(0,0,0,.18)",
              zIndex: 2,
            }}
          >
            <Text textStyle="small-emphasized" style={{ display: "block" }}>
              {tip.row ? tip.row.capability : tip.domain ? t(DOMAIN_LABEL[tip.domain]) : ""}
            </Text>
            <div style={{ fontSize: 18, fontWeight: 700, margin: "2px 0" }}>{money(tip.value)}</div>
            <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, display: "block" }}>
              {((tip.value / (total || g.sum)) * 100).toFixed(1)}% {t("cockpit.flow.ofTotal")}
            </Text>
            {tip.row && (
              <Text textStyle="small" style={{ display: "block", marginTop: 4 }}>
                {t("cockpit.flow.vs30")}: {tip.row.isNew ? t("delta.new") : fmtDelta(tip.row.deltaPct)}
              </Text>
            )}
            {tip.row && (
              <Text textStyle="small-emphasized" style={{ color: Colors.Text.Primary.Default, display: "block", marginTop: 4 }}>
                {t("cockpit.flow.click")}
              </Text>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
