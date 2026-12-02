import React, { useMemo, useState } from "react";
import { Flex, Grid } from "@dynatrace/strato-components/layouts";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useCostModel, type CostRow } from "../../hooks/useCostModel";
import { useCurrency } from "../../context/CurrencyContext";
import { fmtDelta } from "../../utils/format";
import { buildSignals, SEVERITY_RANK } from "../../utils/costSignals";
import { CapabilityDetailSheet } from "../../pages/CapabilityDetailSheet";
import { chartColor } from "../../constants/palette";
import { Tile } from "./CostHero";
import { TILE_INFO } from "../../constants/tileInfo";
import { periodLabels } from "../../utils/periods";
import { Sparkline } from "./Sparkline";
import { SignalsPanel } from "./SignalsPanel";
import { CapabilityRanking } from "./CapabilityRanking";
import { SEVERITY_STYLE } from "./theme";

const DOMAIN_PALETTE_INDEX = { data: 0, infra: 2, dem: 4, platform: 6, other: 9 } as const;

interface DomainCostSummaryProps {
  /** Keeps only the capabilities that belong to this tab. */
  include: (capability: string) => boolean;
  /** Short name of the area, e.g. "Infrastructure & Cloud". */
  area: string;
}

/**
 * The Cost Cockpit pattern, scoped to one tab: four numbers, the signals that
 * concern this area, and the capability ranking. Same shared cost model as
 * the cockpit → identical values, zero additional Grail scan.
 */
export const DomainCostSummary: React.FC<DomainCostSummaryProps> = ({ include, area }) => {
  const { money } = useCurrency();
  const model = useCostModel();
  const [selected, setSelected] = useState<string | null>(null);

  const scoped = useMemo(() => {
    const rows = model.rows.filter((r) => include(r.capability));
    const cost = rows.reduce((s, r) => s + r.cost, 0);
    const withShare: CostRow[] = rows.map((r) => ({ ...r, share: cost > 0 ? (r.cost / cost) * 100 : 0 }));
    const sum = (k: "cost30" | "prev30") => (rows.some((r) => r[k] !== null) ? rows.reduce((s, r) => s + (r[k] ?? 0), 0) : null);
    const cost30 = sum("cost30");
    const prev30 = sum("prev30");
    const deltaPct = cost30 !== null && prev30 !== null && prev30 > 1 ? ((cost30 - prev30) / prev30) * 100 : null;
    // Daily area series = sum of its capabilities per bin.
    const byTs = new Map<number, number>();
    for (const r of rows) for (const p of r.series) byTs.set(p.timestamp, (byTs.get(p.timestamp) ?? 0) + p.cost);
    const series = [...byTs.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    return { rows: withShare, cost, cost30, prev30, deltaPct, series, shareOfBill: model.total > 0 ? (cost / model.total) * 100 : 0 };
  }, [model.rows, model.total, include]);

  const signals = useMemo(
    () =>
      model.isLoading
        ? []
        : buildSignals(
            scoped.rows.map((r) => ({
              capability: r.capability, cost: r.cost, share: r.share, deltaPct: r.deltaPct, isNew: r.isNew,
              cost30: r.cost30, prev30: r.prev30,
              daily: model.window.binInterval === "1d" ? r.series.map((p) => p.cost) : [],
            })),
            { cost30: scoped.cost30, prev30: scoped.prev30, runRate30: null },
            (v) => fmtDelta(v),
            (v) => money(v),
          ).filter((s) => s.capability !== null),
    [model.isLoading, model.window.binInterval, scoped, money],
  );

  const top = scoped.rows[0];
  const P = periodLabels(model.periodFrom);
  const loading = model.isLoading;
  const deltaColor =
    scoped.deltaPct === null ? Colors.Text.Neutral.Subdued
    : scoped.deltaPct > 0.5 ? Colors.Text.Warning.Default
    : scoped.deltaPct < -0.5 ? Colors.Text.Success.Default
    : Colors.Text.Neutral.Subdued;
  const worst = signals.reduce<number>((m, s) => Math.min(m, SEVERITY_RANK[s.severity]), 9);
  const attention = signals.filter((s) => s.severity === "critical" || s.severity === "warning").length;
  const selectedRow = scoped.rows.find((r) => r.capability === selected) ?? null;

  if (!loading && scoped.rows.length === 0) return null;

  return (
    <Flex flexDirection="column" gap={20}>
      <Grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap={16}>
        <Tile
          label={`${area} spend`}
          accent={Colors.Border.Primary.Accent}
          loading={loading}
          value={money(scoped.cost)}
          info={TILE_INFO.areaSpend}
          sub={`${scoped.shareOfBill.toFixed(scoped.shareOfBill < 1 ? 1 : 0)}% of this tenant's spend · ${model.aligned ? P.period : P.last30}`}
        >
          <Sparkline values={scoped.series} color={Colors.Border.Primary.Accent} width={200} height={28} />
        </Tile>
        <Tile
          label="Last 30 days vs previous 30"
          accent={deltaColor}
          loading={loading}
          value={<span style={{ color: deltaColor }}>{fmtDelta(scoped.deltaPct)}</span>}
          info={TILE_INFO.trend}
          sub={scoped.cost30 !== null && scoped.prev30 !== null ? <>{`Now ${money(scoped.cost30)} · ${P.last30}`}<br />{`Before ${money(scoped.prev30)} · ${P.prev30}`}</> : "—"}
        />
        <Tile
          label="Biggest cost driver"
          accent={chartColor(0)}
          loading={loading}
          value={top ? `${top.share.toFixed(0)}%` : "—"}
          info={TILE_INFO.top}
          sub={top ? <>{top.capability}<br />{`${money(top.cost)} · ${model.aligned ? P.period : P.last30}`}</> : undefined}
        />
        <Tile
          label="Signals"
          accent={worst === 0 ? SEVERITY_STYLE.critical.border : worst === 1 ? SEVERITY_STYLE.warning.border : SEVERITY_STYLE.positive.border}
          loading={loading}
          value={attention}
          info={TILE_INFO.signals}
          sub={attention ? "capabilities need attention" : "nothing unusual in this area"}
        />
      </Grid>

      {signals.some((s) => s.severity !== "info") && (
        <SignalsPanel signals={signals} isLoading={loading} onOpenCapability={setSelected} />
      )}

      <CapabilityRanking
        rows={scoped.rows}
        signals={signals}
        isLoading={loading}
        onOpenCapability={setSelected}
        hideDomainFilter
        title={`${area} — capabilities by cost`}
        subtitle="Share is relative to this area. Click a row for the daily breakdown."
      />

      <CapabilityDetailSheet
        capability={selectedRow}
        series={selectedRow?.series ?? []}
        cost30={selectedRow?.cost30 ?? null}
        prevCost30={selectedRow?.prev30 ?? null}
        colorIndex={selectedRow ? DOMAIN_PALETTE_INDEX[selectedRow.domain] : 0}
        timeRange={model.window}
        onDismiss={() => setSelected(null)}
      />
    </Flex>
  );
};
