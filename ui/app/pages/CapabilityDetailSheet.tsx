import React, { useMemo } from "react";
import { Sheet } from "@dynatrace/strato-components-preview/overlays";
import { DataTable } from "@dynatrace/strato-components-preview/tables";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { ConsumptionChart } from "../components/ConsumptionChart";
import { CollapsibleSection } from "../components/CollapsibleSection";
import { Tile } from "../components/cockpit/CostHero";
import { DeltaBadge, WeekdayBars } from "../components/cockpit/PeriodCompare";
import { usePeriodComparison } from "../hooks/usePeriodComparison";
import { useCurrency } from "../context/CurrencyContext";
import { useLang } from "../context/LanguageContext";
import { chartColor } from "../constants/palette";
import { descriptionFor } from "../constants/capabilityInfo";
import type { CapabilityCost, CostTrendPoint } from "../utils/costEngine";
import type { TimeRangeOption } from "../types";
import { fmtNum, fmtDelta } from "../utils/format";

interface CapabilityDetailSheetProps {
  /** Selected capability row. `null` closes the sheet. */
  capability: CapabilityCost | null;
  /** Chronological cost/quantity points for this capability (current window). */
  series: CostTrendPoint[];
  /** Cost over the LAST 30 days (Account-Management-style basis). */
  cost30: number | null;
  /** Cost over the PREVIOUS 30 days (60d→30d ago). */
  prevCost30: number | null;
  /** Palette index — keeps the sheet's charts the same color as the caller. */
  colorIndex: number;
  timeRange: TimeRangeOption;
  onDismiss: () => void;
}

interface BinRow {
  interval: string;
  cost_fmt: string;
  qty_fmt: string;
  delta_fmt: string;
}

/**
 * Per-capability drill-down, built to be read in seconds:
 *   hero (cost + both deltas) → week vs last week bars → cost & quantity
 *   trends → per-interval table on demand.
 * Data comes from the caller plus the cached 30d daily trend, so opening the
 * sheet adds no Grail scan.
 */
export const CapabilityDetailSheet: React.FC<CapabilityDetailSheetProps> = ({
  capability,
  series,
  cost30,
  prevCost30,
  colorIndex,
  timeRange,
  onDismiss,
}) => {
  const { money, currency } = useCurrency();
  const { t, lang } = useLang();
  const week = usePeriodComparison("week");

  const delta30 = useMemo(() => {
    const c = cost30 ?? 0;
    const p = prevCost30 ?? 0;
    if (p <= 1) return { pct: null as number | null, isNew: c > 1 };
    return { pct: ((c - p) / p) * 100, isNew: false };
  }, [cost30, prevCost30]);

  const weekRow = capability ? week.rows.find((r) => r.capability === capability.capability) : undefined;
  const weekDays = capability ? week.daysByCapability.get(capability.capability) ?? [] : [];

  const costSeries = useMemo(() => series.map((p) => ({ timestamp: p.timestamp, value: p.cost })), [series]);
  const qtySeries = useMemo(() => series.map((p) => ({ timestamp: p.timestamp, value: p.quantity })), [series]);
  const currencySymbol = useMemo(() => money(0).replace(/[\d.,\s]/g, "") || currency, [money, currency]);

  const binRows: BinRow[] = useMemo(() => {
    const rows: BinRow[] = [];
    for (let i = 0; i < series.length; i++) {
      const p = series[i];
      const prev = i > 0 ? series[i - 1] : null;
      const pct = prev && prev.cost > 0 ? ((p.cost - prev.cost) / prev.cost) * 100 : null;
      rows.push({
        interval: new Date(p.timestamp).toLocaleString(),
        cost_fmt: money(p.cost),
        qty_fmt: p.quantity > 0 ? `${fmtNum(p.quantity, 2)} ${capability?.unitLabel ?? ""}` : "—",
        delta_fmt: fmtDelta(pct),
      });
    }
    return rows.reverse();
  }, [series, money, capability?.unitLabel]);

  const binColumns = useMemo(
    () => [
      { header: t("capsheet.colInterval"), accessor: "interval" },
      { header: t("capsheet.colCost"), accessor: "cost_fmt" },
      { header: t("capsheet.colQty"), accessor: "qty_fmt" },
      { header: t("capsheet.colDelta"), accessor: "delta_fmt" },
    ],
    [t],
  );

  // Other tenants / whole account: Account Management returns window totals
  // only — no days, no quantities. Hide those sections instead of empty charts.
  const hasDaily = weekDays.some((d) => d.current > 0 || d.previous > 0);
  const noDetail = !hasDaily && costSeries.length === 0;

  const isOpen = Boolean(capability);
  const color = chartColor(colorIndex);
  const windowLabel = timeRange.label.replace(/^Last /, "").trim();

  return (
    <Sheet
      show={isOpen}
      onDismiss={onDismiss}
      title={capability?.capability ?? ""}
      actions={<Button variant="default" onClick={onDismiss}>{t("capsheet.close")}</Button>}
    >
      {isOpen && capability && (
        <Flex flexDirection="column" gap={20} padding={16} style={{ maxWidth: 1280, margin: "0 auto", width: "100%" }}>
          {/* Hero */}
          <div
            className="cc-fade-in"
            style={{
              position: "relative",
              overflow: "hidden",
              borderRadius: 20,
              padding: "20px 24px",
              border: `1px solid ${Colors.Border.Neutral.Default}`,
              background: `linear-gradient(120deg, ${color}33 0%, transparent 55%), ${Colors.Background.Surface.Default}`,
            }}
          >
            <Flex justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={16}>
              <Flex flexDirection="column" gap={6} style={{ maxWidth: 640 }}>
                <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Cost · {windowLabel}
                </Text>
                <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>{money(capability.cost)}</span>
                <Text textStyle="small" style={{ color: Colors.Text.Neutral.Default, lineHeight: 1.5 }}>
                  {descriptionFor(capability.capability, lang)}
                </Text>
              </Flex>
              <Flex gap={12} flexWrap="wrap">
                <Flex flexDirection="column" gap={4} alignItems="flex-start">
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>This week vs last week</Text>
                  {weekRow ? <DeltaBadge pct={weekRow.pct} isNew={weekRow.isNew} diff={weekRow.diff} big /> : <DeltaBadge pct={null} big />}
                  {weekRow && (
                    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
                      {money(weekRow.current)} vs {money(weekRow.previous)}
                    </Text>
                  )}
                </Flex>
                <Flex flexDirection="column" gap={4} alignItems="flex-start">
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>Last 30d vs previous 30d</Text>
                  <DeltaBadge pct={delta30.pct} isNew={delta30.isNew} diff={(cost30 ?? 0) - (prevCost30 ?? 0)} big />
                  {cost30 !== null && (
                    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
                      {money(cost30)} vs {money(prevCost30 ?? 0)}
                    </Text>
                  )}
                </Flex>
              </Flex>
            </Flex>
          </div>

          {/* Compact facts */}
          <Grid gridTemplateColumns="repeat(auto-fit, minmax(200px, 1fr))" gap={12}>
            <Tile label={t("billing.last30")} accent={color} value={cost30 !== null ? money(cost30) : "—"} sub="trailing 30 days" />
            {capability.unitLabel ? (
              <>
                <Tile label={t("capsheet.quantity")} accent={color} value={fmtNum(capability.quantity, 2)} sub={capability.unitLabel} />
                <Tile label={t("capsheet.price")} accent={color} value={money(capability.pricePerUnit, capability.pricePerUnit < 0.01 ? 6 : 4)} sub={`per ${capability.unitLabel.replace(/s$/, "")}`} />
              </>
            ) : (
              <Tile label="Source" accent={color} value="Official" sub="Account Management cost per tenant; quantity and unit price are not exposed there" />
            )}
          </Grid>

          {/* Week vs last week */}
          {hasDaily && (
            <div style={{ borderRadius: 16, border: `1px solid ${Colors.Border.Neutral.Default}`, background: Colors.Background.Surface.Default, padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
              <Text textStyle="base-emphasized">Day by day — this week vs last week</Text>
              <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>Each day next to the same weekday of the previous week. Red = higher than last week, green = lower.</Text>
              <WeekdayBars days={weekDays} color={color} height={170} />
            </div>
          )}

          {noDetail && (
            <div style={{ borderRadius: 14, padding: "12px 16px", border: `1px dashed ${Colors.Border.Neutral.Default}` }}>
              <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, lineHeight: 1.5 }}>
                Daily breakdown and billed quantity are not available for this scope: Account Management returns totals per period, not per day.
                They come from Grail and are shown when this tenant is selected.
              </Text>
            </div>
          )}

          {/* Trends */}
          <Grid gridTemplateColumns="repeat(auto-fit, minmax(300px, 1fr))" gap={16}>
            {costSeries.length > 0 && <ConsumptionChart title={t("capsheet.costOverTime")} series={costSeries} unit={currencySymbol} color={color} height={190} />}
            {capability.unitLabel && qtySeries.some((p) => p.value > 0) && (
              <ConsumptionChart title={t("capsheet.qtyOverTime")} series={qtySeries} unit={capability.unitLabel} color={color} height={190} />
            )}
          </Grid>

          <CollapsibleSection title={t("capsheet.binTable")} summary="Every interval with cost, quantity and change vs the previous interval">
            <DataTable data={binRows} columns={binColumns} sortable resizable />
          </CollapsibleSection>

          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{t("capsheet.note")}</Text>
        </Flex>
      )}
    </Sheet>
  );
};
