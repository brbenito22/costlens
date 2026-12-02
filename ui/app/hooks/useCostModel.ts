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
import { useTenant, ACCOUNT_SCOPE } from "../context/TenantContext";
import { buildOfficialModel, officialLookup } from "../utils/officialModel";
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
  /** Official week totals (last 7 complete days / the 7 before), when known. */
  week?: number | null;
  prevWeek?: number | null;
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
/** Month run-rate from the last 7 COMPLETE days of a cost trend (partial current bin excluded). */
function runRateFromTrend(total: CostTrendPoint[], binH: number): number | null {
  const now = Date.now();
  const binMs = binH * 3_600_000;
  const complete = total.filter((p) => p.timestamp + binMs <= now && p.timestamp >= now - 8 * 86_400_000);
  const last7 = complete.slice(-Math.max(1, Math.round(168 / binH)));
  const days = (last7.length * binH) / 24;
  return days >= 1 ? (last7.reduce((s, p) => s + p.cost, 0) / days) * 30 : null;
}

/**
 * Whole-account view: the per-tenant split can leave out cost that Account
 * Management books at account level (not tied to one tenant). Add that gap
 * as its own row so the total equals the official account total.
 */
function withAccountLevel(m: CostModel, officialTotal: number | null): CostModel {
  if (officialTotal === null || officialTotal <= m.total * 1.005) return m;
  const gap = officialTotal - m.total;
  const row: CostRow = {
    capability: "Account-level (not tied to a tenant)",
    quantity: 0, unitLabel: "", pricePerUnit: 0, cost: gap, unmatched: false,
    domain: "other", share: 0, cost30: null, prev30: null, deltaPct: null, isNew: false,
    series: [], official: true,
  };
  const rows = [...m.rows, row].map((r) => ({ ...r, share: (r.cost / officialTotal) * 100 }));
  rows.sort((a, b) => b.cost - a.cost);
  return { ...m, rows, total: officialTotal };
}

/** Cost model for another tenant / the whole account (official per-environment cost only). */
function officialScopeModel(
  envs: Parameters<typeof buildOfficialModel>[0],
  rateCard: ReturnType<typeof useRateCard>,
  w: { window: TimeRangeOption; aligned: boolean; periodFrom: string | null },
  grail?: Parameters<typeof buildOfficialModel>[1],
): CostModel {
  const o = buildOfficialModel(envs, grail);
  const env = deltaOrNew(o.cost30, o.prev30);
  return {
    isLoading: rateCard.isLoading, error: null, window: w.window, aligned: w.aligned, periodFrom: w.periodFrom,
    rows: o.rows, total: o.total, officialTotal: o.total,
    cost30: o.cost30, prev30: o.prev30, deltaPct: env.pct,
    monthly: o.cost30 * (HOURS_PER_MONTH / RANGE_30D.hours), runRate30: o.runRate30,
    totalSeries: o.totalSeries, rateSource: rateCard.source, currencyFromRateCard: rateCard.currency,
  };
}

interface Inputs {
  rateCard: ReturnType<typeof useRateCard>;
  window: TimeRangeOption;
  detail: BillingDetailRow[];
  d30: BillingDetailRow[];
  p30: BillingDetailRow[];
  trend: BillingTrendRow[];
  officialMap: Map<string, { name: string; periodTotal: number; last30: number | null; prev30: number | null }>;
}

/**
 * Rows for THIS tenant from its Grail billing events. When official
 * per-capability cost exists, it is the ONLY source of cost (Account
 * Management parity): a capability with no official value counts as 0 —
 * never as a Grail estimate — and official capabilities missing from Grail
 * are still listed. Without official data, Grail × rate card is used.
 */
function grailRows(i: Inputs): { rows: CostRow[]; trendTotal: CostTrendPoint[]; binH: number } {
  const rates = i.rateCard.ratesByName;
  const cur = computeCost(i.detail, rates, i.window.hours);
  const c30 = computeCost(i.d30, rates, RANGE_30D.hours);
  const p30 = computeCost(i.p30, rates, RANGE_30D.hours);
  const binH = binHoursOf(i.window.binInterval);
  const trend = computeCostTrend(i.trend, rates, binH);
  const by30 = new Map(c30.rows.filter((r) => !r.unmatched).map((r) => [r.capability, r.cost]));
  const byP30 = new Map(p30.rows.filter((r) => !r.unmatched).map((r) => [r.capability, r.cost]));
  const hasOfficial = i.officialMap.size > 0;

  const toRow = (r: CapabilityCost): CostRow => {
    const o = i.officialMap.get(normalizeCapabilityName(r.capability));
    const cost30 = hasOfficial ? o?.last30 ?? 0 : by30.get(r.capability) ?? null;
    const prev30 = hasOfficial ? o?.prev30 ?? 0 : byP30.get(r.capability) ?? null;
    const d = deltaOrNew(cost30 ?? undefined, prev30 ?? undefined);
    return {
      ...r,
      cost: hasOfficial ? o?.periodTotal ?? 0 : r.cost,
      domain: domainOf(r.capability),
      share: 0, cost30, prev30, deltaPct: d.pct, isNew: d.isNew,
      series: trend.byCapability.get(r.capability) ?? [],
      official: Boolean(o),
    };
  };

  const rows = cur.rows.filter((r) => !r.unmatched).map(toRow);
  if (hasOfficial) {
    const seen = new Set(rows.map((r) => normalizeCapabilityName(r.capability)));
    for (const [k, o] of i.officialMap) {
      if (seen.has(k) || o.periodTotal <= 0) continue;
      rows.push(toRow({ capability: o.name, quantity: 0, unitLabel: "", pricePerUnit: 0, cost: 0, unmatched: false }));
    }
  }
  const kept = rows.filter((r) => r.cost > 0 || (!hasOfficial && r.quantity > 0));
  const total = kept.reduce((s, r) => s + r.cost, 0);
  for (const r of kept) r.share = total > 0 ? (r.cost / total) * 100 : 0;
  kept.sort((a, b) => b.cost - a.cost);
  return { rows: kept, trendTotal: trend.total, binH };
}

/** Final model for paths 3/4 (rows already priced by grailRows). */
function assembleGrailModel(
  g: ReturnType<typeof grailRows>,
  rateCard: ReturnType<typeof useRateCard>,
  w: { window: TimeRangeOption; aligned: boolean; periodFrom: string | null },
  q: { loading: boolean; error: string | null; has30: boolean; hasP30: boolean },
): CostModel {
  const sum = (vals: (number | null)[]) => vals.reduce<number>((s, v) => s + (v ?? 0), 0);
  const official = rateCard.officialByCap.size > 0;
  const cost30 = q.has30 || official ? sum(g.rows.map((r) => r.cost30)) : null;
  const prev30 = q.hasP30 || official ? sum(g.rows.map((r) => r.prev30)) : null;
  const env = deltaOrNew(cost30 ?? undefined, prev30 ?? undefined);
  return {
    isLoading: q.loading,
    error: q.error,
    window: w.window, aligned: w.aligned, periodFrom: w.periodFrom,
    rows: g.rows,
    total: g.rows.reduce((s, r) => s + r.cost, 0),
    officialTotal: rateCard.officialCost?.total ?? null,
    cost30, prev30, deltaPct: env.pct,
    monthly: cost30 !== null ? cost30 * (HOURS_PER_MONTH / RANGE_30D.hours) : null,
    runRate30: runRateFromTrend(g.trendTotal, g.binH),
    totalSeries: g.trendTotal,
    rateSource: rateCard.source,
    currencyFromRateCard: rateCard.currency,
  };
}

export function useCostModel(): CostModel {
  const rateCard = useRateCard();
  const { range: window, aligned, periodFrom } = useBillingPeriod();
  const tenant = useTenant();

  const detailQ = useDql<BillingDetailRow>(useMemo(() => billingDetailByTypeQuery(window), [window]));
  const trendQ = useDql<BillingTrendRow>(useMemo(() => billingCostTrendQuery(window), [window]));
  const d30Q = useDql<BillingDetailRow>(useMemo(() => billingDetailByTypeQuery(RANGE_30D), []));
  const p30Q = useDql<BillingDetailRow>(useMemo(() => billingDetailByTypePrevQuery(RANGE_30D), []));

  return useMemo<CostModel>(() => {
    const w = { window, aligned, periodFrom };
    const grailLoading = detailQ.isLoading || trendQ.isLoading || d30Q.isLoading || p30Q.isLoading;

    // 1) Another tenant / whole account: official per-environment cost only.
    if (tenant.multiTenant && !tenant.isCurrent) {
      const m = officialScopeModel(tenant.selectedEnvironments, rateCard, w);
      return tenant.scope === ACCOUNT_SCOPE ? withAccountLevel(m, rateCard.officialCost?.total ?? null) : m;
    }

    // 2) This tenant with its official per-environment slice (has DAILY values):
    //    official cost, Grail only adds quantity / unit price.
    if (tenant.selectedEnvironments.length > 0) {
      const trend = computeCostTrend((trendQ.data as BillingTrendRow[]) ?? [], rateCard.ratesByName, binHoursOf(window.binInterval));
      const facts = new Map(
        computeCost((detailQ.data as BillingDetailRow[]) ?? [], rateCard.ratesByName, window.hours)
          .rows.filter((r) => !r.unmatched)
          .map((r) => [
            normalizeCapabilityName(r.capability),
            { quantity: r.quantity, unitLabel: r.unitLabel, pricePerUnit: r.pricePerUnit, series: trend.byCapability.get(r.capability) },
          ]),
      );
      return { ...officialScopeModel(tenant.selectedEnvironments, rateCard, w, facts), isLoading: rateCard.isLoading || grailLoading };
    }

    // 3) Official per-capability totals (no per-environment split) or 4) Grail estimate.
    const g = grailRows({
      rateCard, window,
      detail: (detailQ.data as BillingDetailRow[]) ?? [],
      d30: (d30Q.data as BillingDetailRow[]) ?? [],
      p30: (p30Q.data as BillingDetailRow[]) ?? [],
      trend: (trendQ.data as BillingTrendRow[]) ?? [],
      officialMap: tenant.multiTenant ? officialLookup(tenant.selectedEnvironments) : rateCard.officialByCap,
    });
    return assembleGrailModel(g, rateCard, w, {
      loading: rateCard.isLoading || grailLoading,
      error: detailQ.error ?? trendQ.error ?? d30Q.error ?? p30Q.error ?? null,
      has30: Boolean(d30Q.data), hasP30: Boolean(p30Q.data),
    });
  }, [rateCard, tenant, window, aligned, periodFrom, detailQ, trendQ, d30Q, p30Q]);
}
