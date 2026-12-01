import { useMemo } from "react";
import { useDql } from "./useDql";
import { useRateCard } from "./useRateCard";
import { useBillingPeriod } from "./useBillingPeriod";
import {
  computeCost,
  computeCostTrend,
  binHoursOf,
  deltaOrNew,
  type BillingDetailRow,
  type BillingTrendRow,
  type CapabilityCost,
  type CostTrendPoint,
} from "../utils/costEngine";
import { billingDetailByTypeQuery, billingCostTrendQuery, billingDetailByTypePrevQuery } from "../queries";
import { normalizeCapabilityName } from "../constants/rateCard";
import { domainOf, type CostDomain } from "../utils/costSignals";
import { TIME_RANGE_OPTIONS, type TimeRangeOption } from "../types";

const RANGE_30D = TIME_RANGE_OPTIONS.find((t) => t.value === "30d") ?? TIME_RANGE_OPTIONS[4];
const HOURS_PER_MONTH = 730;

export interface CostRow extends CapabilityCost {
  domain: CostDomain;
  /** Share of the period total, 0..100. */
  share: number;
  cost30: number | null;
  prev30: number | null;
  deltaPct: number | null;
  isNew: boolean;
  /** Chronological cost points over the billing window. */
  series: CostTrendPoint[];
  /** True when `cost` comes verbatim from the Subscription API. */
  official: boolean;
}

export interface CostModel {
  isLoading: boolean;
  error: string | null;
  window: TimeRangeOption;
  aligned: boolean;
  periodFrom: string | null;
  rows: CostRow[];
  total: number;
  /** Official subscription total (Subscription API), when configured. */
  officialTotal: number | null;
  cost30: number | null;
  prev30: number | null;
  deltaPct: number | null;
  /** Month projection on the same basis as the Billing tab (last 30d × 730/720). */
  monthly: number | null;
  /** Month projection from the last 7 complete days — reacts faster to change. */
  runRate30: number | null;
  totalSeries: CostTrendPoint[];
  rateSource: "account" | "default";
  currencyFromRateCard: string;
}

/**
 * Single cost model for the Cost Cockpit.
 *
 * QUERY STRATEGY: issues the EXACT same four dt.system.events strings the
 * Billing tab and the per-tab cost panels already run (billing window detail,
 * billing window trend, last 30d, previous 30d). useDql's session cache keys
 * on the query text, so the cockpit, Billing and every cost panel share ONE
 * execution of each — and all four scan ~0 GB (billing usage events are
 * indexed system data, not raw logs/spans). Numbers are therefore identical
 * across tabs by construction.
 */
export function useCostModel(): CostModel {
  const rateCard = useRateCard();
  const { range: window, aligned, periodFrom } = useBillingPeriod();

  const detailQ = useDql<BillingDetailRow>(useMemo(() => billingDetailByTypeQuery(window), [window]));
  const trendQ = useDql<BillingTrendRow>(useMemo(() => billingCostTrendQuery(window), [window]));
  const d30Q = useDql<BillingDetailRow>(useMemo(() => billingDetailByTypeQuery(RANGE_30D), []));
  const p30Q = useDql<BillingDetailRow>(useMemo(() => billingDetailByTypePrevQuery(RANGE_30D), []));

  return useMemo<CostModel>(() => {
    const rates = rateCard.ratesByName;
    const cur = computeCost((detailQ.data as BillingDetailRow[]) ?? [], rates, window.hours);
    const c30 = computeCost((d30Q.data as BillingDetailRow[]) ?? [], rates, RANGE_30D.hours);
    const p30 = computeCost((p30Q.data as BillingDetailRow[]) ?? [], rates, RANGE_30D.hours);
    const binH = binHoursOf(window.binInterval);
    const trend = computeCostTrend((trendQ.data as BillingTrendRow[]) ?? [], rates, binH);

    const by30 = new Map(c30.rows.filter((r) => !r.unmatched).map((r) => [r.capability, r.cost]));
    const byP30 = new Map(p30.rows.filter((r) => !r.unmatched).map((r) => [r.capability, r.cost]));
    const off = (cap: string) => rateCard.officialByCap.get(normalizeCapabilityName(cap));

    const priced = cur.rows.filter((r) => !r.unmatched && (r.quantity > 0 || (off(r.capability)?.periodTotal ?? 0) > 0));
    let total = 0;
    const draft = priced.map((r) => {
      const o = off(r.capability);
      const cost = o?.periodTotal ?? r.cost;
      total += cost;
      const cost30 = o?.last30 ?? by30.get(r.capability) ?? null;
      const prev30 = o?.prev30 ?? byP30.get(r.capability) ?? null;
      const d = deltaOrNew(cost30 ?? undefined, prev30 ?? undefined);
      return {
        ...r,
        cost,
        domain: domainOf(r.capability),
        share: 0,
        cost30,
        prev30,
        deltaPct: d.pct,
        isNew: d.isNew,
        series: trend.byCapability.get(r.capability) ?? [],
        official: Boolean(o),
      } as CostRow;
    });
    for (const r of draft) r.share = total > 0 ? (r.cost / total) * 100 : 0;
    draft.sort((a, b) => b.cost - a.cost);

    // Environment 30d totals (official per-capability values win when present).
    const sum = (vals: (number | null)[]) => vals.reduce<number>((s, v) => s + (v ?? 0), 0);
    const cost30 = d30Q.data ? sum(draft.map((r) => r.cost30)) : null;
    const prev30 = p30Q.data ? sum(draft.map((r) => r.prev30)) : null;
    const env = deltaOrNew(cost30 ?? undefined, prev30 ?? undefined);

    // Run-rate from the last 7 COMPLETE bins-worth of days (excludes the partial current bin).
    const now = Date.now();
    const binMs = binH * 3_600_000;
    const complete = trend.total.filter((p) => p.timestamp + binMs <= now && p.timestamp >= now - 8 * 86_400_000);
    const last7 = complete.slice(-Math.max(1, Math.round(168 / binH)));
    const days = (last7.length * binH) / 24;
    const runRate30 = days >= 1 ? (last7.reduce((s, p) => s + p.cost, 0) / days) * 30 : null;

    return {
      isLoading: rateCard.isLoading || detailQ.isLoading || trendQ.isLoading || d30Q.isLoading || p30Q.isLoading,
      error: detailQ.error ?? trendQ.error ?? d30Q.error ?? p30Q.error ?? null,
      window,
      aligned,
      periodFrom,
      rows: draft,
      total,
      officialTotal: rateCard.officialCost?.total ?? null,
      cost30,
      prev30,
      deltaPct: env.pct,
      monthly: cost30 !== null ? cost30 * (HOURS_PER_MONTH / RANGE_30D.hours) : null,
      runRate30,
      totalSeries: trend.total,
      rateSource: rateCard.source,
      currencyFromRateCard: rateCard.currency,
    };
  }, [rateCard, window, aligned, periodFrom, detailQ, trendQ, d30Q, p30Q]);
}
