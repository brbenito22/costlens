import { useMemo } from "react";
import { useDql } from "./useDql";
import { useRateCard } from "./useRateCard";
import { useCostModel } from "./useCostModel";
import { useTenant } from "../context/TenantContext";
import { computeCostTrend, type BillingTrendRow } from "../utils/costEngine";
import { billingCostTrendQuery } from "../queries";
import { domainOf, type CostDomain } from "../utils/costSignals";
import { TIME_RANGE_OPTIONS } from "../types";

const RANGE_30D = TIME_RANGE_OPTIONS.find((t) => t.value === "30d") ?? TIME_RANGE_OPTIONS[4];
const DAY = 86_400_000;

export type ComparisonMode = "week" | "month";

export interface ComparisonRow {
  capability: string;
  domain: CostDomain;
  current: number;
  previous: number;
  /** current − previous */
  diff: number;
  /** % change; null when previous ≈ 0 */
  pct: number | null;
  isNew: boolean;
}

export interface DayPair {
  /** Weekday label of the CURRENT week's day (Mon, Tue…). */
  label: string;
  current: number;
  previous: number;
}

export interface PeriodComparison {
  isLoading: boolean;
  error: string | null;
  mode: ComparisonMode;
  /** Human labels for the two windows. */
  currentLabel: string;
  previousLabel: string;
  rows: ComparisonRow[];
  totalCurrent: number;
  totalPrevious: number;
  totalPct: number | null;
  /** Day-by-day pairs (week mode only): day N of this week vs the same weekday last week. */
  days: DayPair[];
  /** Per-capability day pairs (week mode) — used by the detail sheet. */
  daysByCapability: Map<string, DayPair[]>;
}

const fmtDay = (ts: number) => new Date(ts).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
const fmtDate = (ts: number) => new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const pctOf = (cur: number, prev: number) => (prev > 0.01 ? ((cur - prev) / prev) * 100 : null);

/**
 * "This week vs last week" (or 30d vs previous 30d) per capability.
 *
 * WEEK: the last 7 COMPLETE UTC days vs the 7 days before them — today is
 * excluded because a partial day would always read as a drop. Built from the
 * 30-day DAILY cost trend (one dt.system.events query, ~0 GB, the same string
 * the cockpit uses → usually a cache hit).
 * MONTH: reuses the cost model's last-30d / previous-30d values (official
 * Subscription API figures when the account rate card is configured).
 */
/** Week comparison from official week totals (last 7 complete days vs the 7 before). */
function officialWeek(rows: ReturnType<typeof useCostModel>["rows"], isLoading: boolean, error: string | null): PeriodComparison {
  const todayStart = Math.floor(Date.now() / DAY) * DAY;
  const out: ComparisonRow[] = rows
    .filter((r) => (r.week ?? 0) > 0 || (r.prevWeek ?? 0) > 0)
    .map((r) => {
      const current = r.week ?? 0;
      const previous = r.prevWeek ?? 0;
      return { capability: r.capability, domain: r.domain, current, previous, diff: current - previous, pct: pctOf(current, previous), isNew: previous <= 0.01 && current > 0.01 };
    });
  const totalCurrent = out.reduce((s, r) => s + r.current, 0);
  const totalPrevious = out.reduce((s, r) => s + r.previous, 0);
  return {
    isLoading, error, mode: "week",
    currentLabel: `This week (${fmtDate(todayStart - 7 * DAY)} – ${fmtDate(todayStart - DAY)})`,
    previousLabel: `Last week (${fmtDate(todayStart - 14 * DAY)} – ${fmtDate(todayStart - 8 * DAY)})`,
    rows: out, totalCurrent, totalPrevious, totalPct: pctOf(totalCurrent, totalPrevious),
    days: [], daysByCapability: new Map(),
  };
}

export function usePeriodComparison(mode: ComparisonMode): PeriodComparison {
  const rateCard = useRateCard();
  const model = useCostModel();
  const tenant = useTenant();
  const trendQ = useDql<BillingTrendRow>(useMemo(() => billingCostTrendQuery(RANGE_30D), []));

  return useMemo<PeriodComparison>(() => {
    const isLoading = rateCard.isLoading || trendQ.isLoading || model.isLoading;
    const error = trendQ.error ?? model.error;

    if (mode === "month") {
      const rows: ComparisonRow[] = model.rows
        .filter((r) => (r.cost30 ?? 0) > 0 || (r.prev30 ?? 0) > 0)
        .map((r) => {
          const current = r.cost30 ?? 0;
          const previous = r.prev30 ?? 0;
          return { capability: r.capability, domain: r.domain, current, previous, diff: current - previous, pct: pctOf(current, previous), isNew: previous <= 0.01 && current > 0.01 };
        });
      const totalCurrent = rows.reduce((s, r) => s + r.current, 0);
      const totalPrevious = rows.reduce((s, r) => s + r.previous, 0);
      return {
        isLoading, error, mode,
        currentLabel: "Last 30 days", previousLabel: "Previous 30 days",
        rows, totalCurrent, totalPrevious, totalPct: pctOf(totalCurrent, totalPrevious),
        days: [], daysByCapability: new Map(),
      };
    }

    // Other tenant / whole account: daily official cost from the cost model
    // (this tenant's Grail trend does not apply there).
    // Official daily values whenever the per-environment split exists (other
    // scopes AND this tenant), so the comparison matches Account Management.
    // Other tenants / whole account: official values only (no Grail there).
    // This tenant keeps its Grail daily trend for the day-by-day bars, as before.
    const otherScope = tenant.multiTenant && !tenant.isCurrent;
    // The per-tenant API returns window TOTALS, not days: use the official
    // week totals directly (no day-by-day bars) when no daily series exists.
    if (otherScope && !model.rows.some((r) => r.series.length > 0)) return officialWeek(model.rows, isLoading, error);
    const byCapability = otherScope
      ? new Map(model.rows.map((r) => [r.capability, r.series]))
      : computeCostTrend((trendQ.data as BillingTrendRow[]) ?? [], rateCard.ratesByName, 24).byCapability;
    const todayStart = Math.floor(Date.now() / DAY) * DAY;
    const curStart = todayStart - 7 * DAY;
    const prevStart = todayStart - 14 * DAY;
    const dayIndex = (ts: number, start: number) => Math.floor((ts - start) / DAY);

    const totalsCur = new Array(7).fill(0);
    const totalsPrev = new Array(7).fill(0);
    const rows: ComparisonRow[] = [];
    const daysByCapability = new Map<string, DayPair[]>();
    const labels = Array.from({ length: 7 }, (_, i) => fmtDay(curStart + i * DAY));

    for (const [cap, points] of byCapability) {
      const cur = new Array(7).fill(0);
      const prev = new Array(7).fill(0);
      for (const p of points) {
        if (p.timestamp >= curStart && p.timestamp < todayStart) cur[dayIndex(p.timestamp, curStart)] += p.cost;
        else if (p.timestamp >= prevStart && p.timestamp < curStart) prev[dayIndex(p.timestamp, prevStart)] += p.cost;
      }
      const current = cur.reduce((a, b) => a + b, 0);
      const previous = prev.reduce((a, b) => a + b, 0);
      cur.forEach((v, i) => { totalsCur[i] += v; totalsPrev[i] += prev[i]; });
      daysByCapability.set(cap, labels.map((label, i) => ({ label, current: cur[i], previous: prev[i] })));
      if (current > 0 || previous > 0) {
        rows.push({ capability: cap, domain: domainOf(cap), current, previous, diff: current - previous, pct: pctOf(current, previous), isNew: previous <= 0.01 && current > 0.01 });
      }
    }
    const totalCurrent = totalsCur.reduce((a, b) => a + b, 0);
    const totalPrevious = totalsPrev.reduce((a, b) => a + b, 0);
    return {
      isLoading, error, mode,
      currentLabel: `This week (${fmtDate(curStart)} – ${fmtDate(todayStart - DAY)})`,
      previousLabel: `Last week (${fmtDate(prevStart)} – ${fmtDate(curStart - DAY)})`,
      rows, totalCurrent, totalPrevious, totalPct: pctOf(totalCurrent, totalPrevious),
      days: labels.map((label, i) => ({ label, current: totalsCur[i], previous: totalsPrev[i] })),
      daysByCapability,
    };
  }, [mode, rateCard.isLoading, rateCard.ratesByName, trendQ.data, trendQ.isLoading, trendQ.error, model, tenant]);
}
