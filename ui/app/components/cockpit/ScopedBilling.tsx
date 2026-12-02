import React, { useMemo, useState } from "react";
import { Flex, Grid } from "@dynatrace/strato-components/layouts";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { PageHeader } from "../PageHeader";
import { ConsumptionChart } from "../ConsumptionChart";
import { GrailOnly } from "../TenantSelector";
import { Tile } from "./CostHero";
import { TILE_INFO } from "../../constants/tileInfo";
import { periodLabels } from "../../utils/periods";
import { PeriodCompare } from "./PeriodCompare";
import { CapabilityDetailSheet } from "../../pages/CapabilityDetailSheet";
import { useCostModel } from "../../hooks/useCostModel";
import { CostDiagnostics } from "../CostDiagnostics";
import { useTenant } from "../../context/TenantContext";
import { useCurrency } from "../../context/CurrencyContext";
import { fmtDelta } from "../../utils/format";
import { chartColor } from "../../constants/palette";

const DOMAIN_PALETTE_INDEX = { data: 0, infra: 2, dem: 4, platform: 6, other: 9 } as const;

/**
 * Billing for another tenant or the whole account. Only official
 * per-environment cost exists there (no Grail quantities), so the tab shows
 * the totals, the cost trend and the week/30d comparison — the same pieces
 * the regular Billing tab has, minus the quantity-based estimates.
 */
export const ScopedBilling: React.FC = () => {
  const model = useCostModel();
  const tenant = useTenant();
  const { money, currency } = useCurrency();
  const [selected, setSelected] = useState<string | null>(null);
  const row = model.rows.find((r) => r.capability === selected) ?? null;
  const series = useMemo(() => model.totalSeries.map((p) => ({ timestamp: p.timestamp, value: p.cost })), [model.totalSeries]);
  const P = periodLabels(model.periodFrom);
  const deltaColor = model.deltaPct === null ? Colors.Text.Neutral.Subdued : model.deltaPct > 0.5 ? Colors.Text.Warning.Default : Colors.Text.Success.Default;

  return (
    <Flex flexDirection="column" gap={24} padding={24} style={{ maxWidth: 1480 }}>
      <PageHeader title="Billing & Cost Analysis" subtitle={`${tenant.scopeLabel} · official cost from Account Management (Subscription API).`} />

      <Grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap={16}>
        <Tile label="Cost (billing period)" info={tenant.scope === "account" ? TILE_INFO.accountSpend : TILE_INFO.spend} accent={Colors.Border.Primary.Accent} loading={model.isLoading} value={money(model.total)} sub={<>{tenant.scopeLabel}<br />{`Billing period · ${P.period}`}</>} />
        <Tile label="Last 30 days vs previous 30" info={TILE_INFO.trend} accent={deltaColor} loading={model.isLoading} value={<span style={{ color: deltaColor }}>{fmtDelta(model.deltaPct)}</span>} sub={<>{`Now ${money(model.cost30 ?? 0)} · ${P.last30}`}<br />{`Before ${money(model.prev30 ?? 0)} · ${P.prev30}`}</>} />
        <Tile label="Monthly projection" info={TILE_INFO.forecast} accent={chartColor(3)} loading={model.isLoading} value={model.monthly !== null ? money(model.monthly) : "—"} sub={<>{`Pace of ${P.last30}`}<br />{model.runRate30 !== null ? `Last 7 days (${P.week}): ${money(model.runRate30)}/month` : ""}</>} />
        <Tile label="Annual projection" info={TILE_INFO.annual} accent={chartColor(5)} loading={model.isLoading} value={model.monthly !== null ? money(model.monthly * 12) : "—"} sub="Monthly projection × 12" />
      </Grid>

      <ConsumptionChart title="Daily cost (official) · last 60 days" series={series} unit={currency} color={Colors.Border.Primary.Accent} height={220} />

      <PeriodCompare onOpenCapability={setSelected} />

      <GrailOnly what="Billed quantity, unit price and the app's own query cost">
        <span />
      </GrailOnly>

      <CostDiagnostics />

      <CapabilityDetailSheet
        capability={row}
        series={row?.series ?? []}
        cost30={row?.cost30 ?? null}
        prevCost30={row?.prev30 ?? null}
        colorIndex={row ? DOMAIN_PALETTE_INDEX[row.domain] : 0}
        timeRange={model.window}
        onDismiss={() => setSelected(null)}
      />
    </Flex>
  );
};
