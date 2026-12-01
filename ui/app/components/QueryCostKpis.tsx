import React from "react";
import { Grid } from "@dynatrace/strato-components/layouts";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { Tile } from "./cockpit/CostHero";
import { SEVERITY_STYLE } from "./cockpit/theme";
import { chartColor } from "../constants/palette";
import { useCurrency } from "../context/CurrencyContext";
import { useLang } from "../context/LanguageContext";
import { fmtNum, fmtGib, fmtInt } from "../utils/format";
import type { QueryCostState } from "../hooks/useQueryCost";

/** Reconciliation caption: "✓ matches" when within 1%, signed delta otherwise. */
function reconLabel(reconPct: number | null, t: (k: "query.recon.match" | "query.recon.off") => string): string | undefined {
  if (reconPct === null) return undefined;
  if (Math.abs(reconPct) < 1) return `✓ ${t("query.recon.match")}`;
  return `${reconPct > 0 ? "+" : ""}${fmtNum(reconPct)}% ${t("query.recon.off")}`;
}

/** Green / amber / red accent from a GiB size and two thresholds. */
const sizeAccent = (gib: number, warn: number, crit: number) =>
  gib >= crit ? SEVERITY_STYLE.critical.border : gib >= warn ? SEVERITY_STYLE.warning.border : SEVERITY_STYLE.positive.border;

/**
 * Headline numbers for the Query Cost tab, in the same tile style as the
 * cockpit: spend (reconciled with the official figure), volume scanned, how
 * many queries, and the two "shape" signals — average and largest single
 * query — that separate a badly written query from a merely busy one.
 */
export const QueryCostKpis: React.FC<{ q: QueryCostState }> = ({ q }) => {
  const { money } = useCurrency();
  const { t } = useLang();
  const avgAll = q.totalQueries > 0 ? q.totalGib / q.totalQueries : 0;
  const loading = q.isLoading;

  return (
    <Grid gridTemplateColumns="repeat(auto-fit, minmax(210px, 1fr))" gap={16}>
      <Tile
        label={t("query.total")}
        accent={Colors.Border.Primary.Accent}
        loading={loading}
        value={q.error ? "N/A" : money(q.totalCost)}
        sub={reconLabel(q.reconPct, t) ?? "Grail query spend in the billing window"}
      />
      {q.officialQueryCost !== null && (
        <Tile label={t("query.official")} accent={SEVERITY_STYLE.positive.border} value={money(q.officialQueryCost)} sub="Subscription API" />
      )}
      <Tile label={t("query.scanned")} accent={chartColor(0)} loading={loading} value={fmtGib(q.totalGib)} sub="data read by all queries" />
      <Tile label={t("query.count")} accent={chartColor(2)} loading={loading} value={fmtInt(q.totalQueries)} sub={q.aiQueries > 0 ? `${fmtInt(q.aiQueries)} from AI / Davis` : "distinct query executions"} />
      <Tile
        label={t("query.avg")}
        accent={sizeAccent(avgAll, 10, 100)}
        loading={loading}
        value={fmtGib(avgAll)}
        sub={avgAll >= 10 ? "heavy on average — add early filters" : "healthy average size"}
      />
      <Tile
        label={t("query.biggest")}
        accent={sizeAccent(q.maxGib, 10, 100)}
        loading={loading}
        value={fmtGib(q.maxGib)}
        sub={q.maxGib >= 100 ? "a single query scanned a lot — check below" : "no runaway query"}
      />
    </Grid>
  );
};
