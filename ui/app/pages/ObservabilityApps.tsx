import React, { useMemo, useState } from "react";
import { Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { PageHeader } from "../components/PageHeader";
import { DeltaBadge } from "../components/cockpit/PeriodCompare";
import { Sparkline } from "../components/cockpit/Sparkline";
import { DOMAIN_COLOR } from "../components/cockpit/theme";
import { useCostModel } from "../hooks/useCostModel";
import { useCurrency } from "../context/CurrencyContext";
import { ObservabilityArea, includeObservability } from "./Observability";
import { ApplicationsArea, includeApplications } from "./Applications";
import type { TimeRangeOption } from "../types";

type AreaKey = "observability" | "applications";

interface AreaDef {
  key: AreaKey;
  title: string;
  hint: string;
  color: string;
  include: (cap: string) => boolean;
}

const AREAS: AreaDef[] = [
  { key: "observability", title: "Observability data", hint: "Logs · traces · events · business events", color: DOMAIN_COLOR.data, include: includeObservability },
  { key: "applications", title: "Digital experience & platform", hint: "RUM · Synthetic · AppEngine · automations", color: DOMAIN_COLOR.dem, include: includeApplications },
];

/**
 * Observability & Apps — two areas, one tab. The two area cards at the top
 * show each area's spend and trend side by side and act as the switch; the
 * selected area renders below with the usual cost-first layout.
 */
export const ObservabilityApps: React.FC<{ timeRange: TimeRangeOption }> = ({ timeRange }) => {
  const { money } = useCurrency();
  const model = useCostModel();
  const [area, setArea] = useState<AreaKey>("observability");

  const stats = useMemo(
    () =>
      AREAS.map((a) => {
        const rows = model.rows.filter((r) => a.include(r.capability));
        const cost = rows.reduce((s, r) => s + r.cost, 0);
        const c30 = rows.reduce((s, r) => s + (r.cost30 ?? 0), 0);
        const p30 = rows.reduce((s, r) => s + (r.prev30 ?? 0), 0);
        const byTs = new Map<number, number>();
        for (const r of rows) for (const p of r.series) byTs.set(p.timestamp, (byTs.get(p.timestamp) ?? 0) + p.cost);
        return {
          ...a,
          cost,
          share: model.total > 0 ? (cost / model.total) * 100 : 0,
          pct: p30 > 1 ? ((c30 - p30) / p30) * 100 : null,
          diff: c30 - p30,
          spark: [...byTs.entries()].sort((x, y) => x[0] - y[0]).map(([, v]) => v),
          count: rows.length,
        };
      }),
    [model.rows, model.total],
  );

  return (
    <Flex flexDirection="column" gap={24} padding={24} style={{ maxWidth: 1480 }}>
      <PageHeader
        title="Observability & Apps"
        subtitle="Two areas in one place: the data you ingest and query, and the digital-experience & platform services. Pick an area below."
      />

      <Grid gridTemplateColumns="repeat(auto-fit, minmax(320px, 1fr))" gap={16}>
        {stats.map((s) => {
          const active = s.key === area;
          return (
            <div
              key={s.key}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              className="cc-clickable"
              onClick={() => setArea(s.key)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setArea(s.key); }}
              style={{
                position: "relative",
                overflow: "hidden",
                borderRadius: 18,
                padding: "16px 20px",
                border: `2px solid ${active ? s.color : Colors.Border.Neutral.Default}`,
                background: active ? `linear-gradient(120deg, ${s.color}2e 0%, transparent 60%), ${Colors.Background.Surface.Default}` : Colors.Background.Surface.Default,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <Flex justifyContent="space-between" alignItems="center" gap={8}>
                <Flex alignItems="center" gap={8}>
                  <span style={{ width: 12, height: 12, borderRadius: 4, background: s.color }} />
                  <Text textStyle="base-emphasized">{s.title}</Text>
                </Flex>
                {active && <span style={{ fontSize: 11, fontWeight: 700, color: s.color, letterSpacing: "0.05em" }}>SELECTED</span>}
              </Flex>
              <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{s.hint}</Text>
              <Flex justifyContent="space-between" alignItems="flex-end" gap={12}>
                <Flex flexDirection="column" gap={4}>
                  <Flex alignItems="baseline" gap={12}>
                    <span style={{ fontSize: 28, fontWeight: 700, lineHeight: 1 }}>{model.isLoading ? "…" : money(s.cost)}</span>
                    {!model.isLoading && <DeltaBadge pct={s.pct} diff={s.diff} />}
                  </Flex>
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
                    {s.share.toFixed(s.share < 1 ? 1 : 0)}% of tenant spend · {s.count} capabilities · vs previous 30d
                  </Text>
                </Flex>
                <Sparkline values={s.spark} color={s.color} width={140} height={36} />
              </Flex>
            </div>
          );
        })}
      </Grid>

      <div key={area} className="cc-fade-in" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        {area === "observability" ? <ObservabilityArea timeRange={timeRange} /> : <ApplicationsArea timeRange={timeRange} />}
      </div>
    </Flex>
  );
};
