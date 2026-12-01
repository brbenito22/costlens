import React, { useMemo, useState } from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { TextInput } from "@dynatrace/strato-components-preview/forms";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useCurrency } from "../../context/CurrencyContext";
import { useLang } from "../../context/LanguageContext";
import { fmtDelta } from "../../utils/format";
import type { CostRow } from "../../hooks/useCostModel";
import { DOMAIN_LABEL, DOMAIN_ORDER, capabilitySeverity, type CostDomain, type CostSignal } from "../../utils/costSignals";
import { Sparkline } from "./Sparkline";
import { CARD_RADIUS, DOMAIN_COLOR, SEVERITY_STYLE } from "./theme";

type SortKey = "cost" | "growth" | "name";

interface CapabilityRankingProps {
  rows: CostRow[];
  signals: CostSignal[];
  isLoading: boolean;
  onOpenCapability: (capability: string) => void;
  /** Hide the area chips (single-area tabs). */
  hideDomainFilter?: boolean;
  title?: string;
  subtitle?: string;
}

const pill = (active: boolean, color?: string): React.CSSProperties => ({
  border: `1px solid ${active ? (color ?? Colors.Border.Primary.Accent) : Colors.Border.Neutral.Default}`,
  background: active ? Colors.Background.Container.Primary.Default : "transparent",
  color: Colors.Text.Neutral.Default,
  borderRadius: 999,
  padding: "4px 12px",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  transition: "all .12s ease",
});

/** Searchable, filterable ranking — one line per capability, everything needed to decide. */
export const CapabilityRanking: React.FC<CapabilityRankingProps> = ({ rows, signals, isLoading, onOpenCapability, hideDomainFilter, title, subtitle }) => {
  const { money } = useCurrency();
  const { t } = useLang();
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState<CostDomain | "all">("all");
  const [sort, setSort] = useState<SortKey>("cost");
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  const domains = useMemo(() => DOMAIN_ORDER.filter((d) => rows.some((r) => r.domain === d)), [rows]);
  const maxCost = rows[0]?.cost ?? 1;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter((r) => {
      if (domain !== "all" && r.domain !== domain) return false;
      if (q && !r.capability.toLowerCase().includes(q)) return false;
      if (onlyAlerts) {
        const s = capabilitySeverity(signals, r.capability);
        if (s !== "critical" && s !== "warning") return false;
      }
      return true;
    });
    const growth = (r: CostRow) => (r.isNew ? Number.POSITIVE_INFINITY : r.deltaPct ?? Number.NEGATIVE_INFINITY);
    return filtered.sort((a, b) =>
      sort === "cost" ? b.cost - a.cost : sort === "growth" ? growth(b) - growth(a) : a.capability.localeCompare(b.capability),
    );
  }, [rows, query, domain, sort, onlyAlerts, signals]);

  const filteredTotal = list.reduce((s, r) => s + r.cost, 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Flex justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={8}>
        <Flex flexDirection="column" gap={2}>
          <Heading level={4} style={{ margin: 0 }}>{title ?? t("cockpit.rank.title")}</Heading>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{subtitle ?? t("cockpit.rank.subtitle")}</Text>
        </Flex>
        <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Default }}>
          {t("cockpit.rank.filtered", { n: list.length, total: money(filteredTotal) })}
        </Text>
      </Flex>

      {/* Controls */}
      <Flex gap={12} alignItems="center" flexWrap="wrap">
        <div style={{ width: 280 }}>
          <TextInput value={query} onChange={(v: string) => setQuery(v)} placeholder={t("cockpit.rank.search")} />
        </div>
        {!hideDomainFilter && <Flex gap={6} flexWrap="wrap">
          <button type="button" style={pill(domain === "all")} onClick={() => setDomain("all")}>{t("cockpit.sev.all")}</button>
          {domains.map((d) => (
            <button key={d} type="button" style={pill(domain === d, DOMAIN_COLOR[d])} onClick={() => setDomain(d)}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: DOMAIN_COLOR[d] }} />
              {t(DOMAIN_LABEL[d])}
            </button>
          ))}
        </Flex>}
        <span style={{ flex: 1 }} />
        <button type="button" style={pill(onlyAlerts, SEVERITY_STYLE.warning.border)} onClick={() => setOnlyAlerts((v) => !v)}>
          <span style={{ color: SEVERITY_STYLE.warning.fg }}>▲</span> {t("cockpit.rank.onlyAlerts")}
        </button>
        <Flex gap={4} alignItems="center">
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{t("cockpit.rank.sort")}</Text>
          {(["cost", "growth", "name"] as SortKey[]).map((k) => (
            <button key={k} type="button" style={pill(sort === k)} onClick={() => setSort(k)}>{t(`cockpit.rank.sort.${k}` as const)}</button>
          ))}
        </Flex>
      </Flex>

      {/* Table */}
      <div style={{ borderRadius: CARD_RADIUS, border: `1px solid ${Colors.Border.Neutral.Default}`, overflow: "hidden", background: Colors.Background.Surface.Default }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "36px minmax(220px, 2.2fr) 130px minmax(140px, 1.4fr) 120px 110px",
            gap: 12,
            padding: "10px 16px",
            background: Colors.Background.Container.Neutral.Subdued,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            color: Colors.Text.Neutral.Subdued,
          }}
        >
          <span>#</span>
          <span>{t("cockpit.rank.col.cap")}</span>
          <span>{t("cockpit.rank.col.trend")}</span>
          <span>{t("cockpit.rank.col.share")}</span>
          <span style={{ textAlign: "right" }}>{t("cockpit.rank.col.cost")}</span>
          <span style={{ textAlign: "right" }}>{t("cockpit.rank.col.delta")}</span>
        </div>

        {isLoading && (
          <div style={{ padding: 20 }}><Text className="cc-pulse" style={{ color: Colors.Text.Neutral.Subdued }}>{t("cockpit.loading")}</Text></div>
        )}
        {!isLoading && list.length === 0 && (
          <div style={{ padding: 20 }}><Text style={{ color: Colors.Text.Neutral.Subdued }}>{t("cockpit.rank.empty")}</Text></div>
        )}

        {!isLoading && list.map((r, i) => {
          const color = DOMAIN_COLOR[r.domain];
          const sev = capabilitySeverity(signals, r.capability);
          const st = sev ? SEVERITY_STYLE[sev] : null;
          const up = r.isNew || (r.deltaPct ?? 0) > 0.5;
          const down = (r.deltaPct ?? 0) < -0.5;
          return (
            <div
              key={r.capability}
              className="cc-row"
              role="button"
              tabIndex={0}
              onClick={() => onOpenCapability(r.capability)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onOpenCapability(r.capability); }}
              style={{
                display: "grid",
                gridTemplateColumns: "36px minmax(220px, 2.2fr) 130px minmax(140px, 1.4fr) 120px 110px",
                gap: 12,
                alignItems: "center",
                padding: "10px 16px",
                borderTop: `1px solid ${Colors.Border.Neutral.Default}`,
                cursor: "pointer",
              }}
            >
              <span style={{ fontWeight: 700, color: Colors.Text.Neutral.Subdued }}>{i + 1}</span>
              <Flex alignItems="center" gap={12} style={{ minWidth: 0 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: color, flexShrink: 0 }} />
                <Flex flexDirection="column" gap={0} style={{ minWidth: 0 }}>
                  <Text textStyle="base-emphasized" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {r.capability}
                  </Text>
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
                    {t(DOMAIN_LABEL[r.domain])}{r.official ? ` · ${t("cockpit.rank.official")}` : ""}
                  </Text>
                </Flex>
                {st && sev && sev !== "info" && (
                  <span
                    title={t(`cockpit.sev.${sev}` as const)}
                    style={{ marginLeft: "auto", flexShrink: 0, fontSize: 10, fontWeight: 700, color: st.fg, background: st.bg, border: `1px solid ${st.border}`, borderRadius: 999, padding: "2px 8px" }}
                  >
                    {st.glyph} {t(`cockpit.sev.${sev}` as const)}
                  </span>
                )}
              </Flex>
              <Sparkline values={r.series.map((p) => p.cost)} color={color} width={120} height={28} />
              <Flex flexDirection="column" gap={4}>
                <div style={{ height: 8, borderRadius: 999, background: Colors.Background.Container.Neutral.Default, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.max(2, (r.cost / maxCost) * 100)}%`, background: color, borderRadius: 999, transition: "width .3s ease" }} />
                </div>
                <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{r.share.toFixed(1)}%</Text>
              </Flex>
              <Text textStyle="base-emphasized" style={{ textAlign: "right" }}>{money(r.cost)}</Text>
              <span
                style={{
                  justifySelf: "end",
                  fontSize: 12,
                  fontWeight: 700,
                  borderRadius: 999,
                  padding: "3px 10px",
                  color: up ? SEVERITY_STYLE.warning.fg : down ? SEVERITY_STYLE.positive.fg : Colors.Text.Neutral.Subdued,
                  background: up ? SEVERITY_STYLE.warning.bg : down ? SEVERITY_STYLE.positive.bg : Colors.Background.Container.Neutral.Default,
                }}
              >
                {r.isNew ? t("delta.new") : fmtDelta(r.deltaPct)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
