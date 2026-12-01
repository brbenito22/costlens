import React, { useMemo, useRef, useState } from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { PageHeader } from "../components/PageHeader";
import { CostHero } from "../components/cockpit/CostHero";
import { SignalsPanel } from "../components/cockpit/SignalsPanel";
import { CostFlow } from "../components/cockpit/CostFlow";
import { CapabilityRanking } from "../components/cockpit/CapabilityRanking";
import { CapabilityDetailSheet } from "./CapabilityDetailSheet";
import { useCostModel } from "../hooks/useCostModel";
import { useCurrency } from "../context/CurrencyContext";
import { useLang } from "../context/LanguageContext";
import { buildSignals } from "../utils/costSignals";
import { fmtDelta } from "../utils/format";
import { CARD_RADIUS } from "../components/cockpit/theme";

const DOMAIN_PALETTE_INDEX = { data: 0, infra: 2, dem: 4, platform: 6, other: 9 } as const;

/**
 * Cost Cockpit — the landing view. Answers three questions, in order:
 *   1. How much are we spending, and is it going up?   (hero KPIs)
 *   2. What needs attention?                            (automatic signals)
 *   3. Where exactly is the money going?                (flow + ranking)
 * Every figure comes from one shared cost model (4 dt.system.events queries,
 * ~0 GB scanned, deduplicated with the Billing tab).
 */
export const CostCockpit: React.FC = () => {
  const { money } = useCurrency();
  const { t } = useLang();
  const model = useCostModel();
  const [selected, setSelected] = useState<string | null>(null);
  const signalsRef = useRef<HTMLDivElement>(null);

  const signals = useMemo(
    () =>
      model.isLoading
        ? []
        : buildSignals(
            model.rows.map((r) => ({
              capability: r.capability,
              cost: r.cost,
              share: r.share,
              deltaPct: r.deltaPct,
              isNew: r.isNew,
              cost30: r.cost30,
              prev30: r.prev30,
              daily: model.window.binInterval === "1d" ? r.series.map((p) => p.cost) : [],
            })),
            { cost30: model.cost30, prev30: model.prev30, runRate30: model.runRate30 },
            (v) => fmtDelta(v),
            (v) => money(v),
          ),
    [model, money],
  );

  const selectedRow = model.rows.find((r) => r.capability === selected) ?? null;

  return (
    <Flex flexDirection="column" gap={32} padding={24} style={{ maxWidth: 1480 }}>
      <PageHeader
        title={t("cockpit.title")}
        subtitle={t("cockpit.subtitle")}
        actions={
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 999,
              padding: "4px 12px",
              color: model.rateSource === "account" ? Colors.Text.Success.Default : Colors.Text.Warning.Default,
              background: model.rateSource === "account" ? Colors.Background.Container.Success.Default : Colors.Background.Container.Warning.Default,
            }}
            title={t("cockpit.rateSource.info")}
          >
            {model.rateSource === "account" ? t("cockpit.rateSource.account") : t("cockpit.rateSource.default")}
          </span>
        }
      />

      {model.error && (
        <div style={{ borderRadius: CARD_RADIUS, padding: 14, background: Colors.Background.Container.Critical.Default, color: Colors.Text.Critical.Default }}>
          <Text>{t("cockpit.error")}: {model.error}</Text>
        </div>
      )}

      <CostHero model={model} signals={signals} onShowSignals={() => signalsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />

      <CostFlow rows={model.rows} total={model.total} signals={signals} isLoading={model.isLoading} onOpenCapability={setSelected} />

      <SignalsPanel ref={signalsRef} signals={signals} isLoading={model.isLoading} onOpenCapability={setSelected} />

      <CapabilityRanking rows={model.rows} signals={signals} isLoading={model.isLoading} onOpenCapability={setSelected} />

      <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
        {t("cockpit.footer")}
      </Text>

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
