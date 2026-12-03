import type { EnvironmentCost, OfficialCapabilityCost } from "../constants/rateCard";
import { normalizeCapabilityName } from "../constants/rateCard";
import type { CostTrendPoint } from "./costEngine";
import { deltaOrNew } from "./costEngine";
import { domainOf } from "./costSignals";
import type { CostRow } from "../hooks/useCostModel";

const DAY = 86_400_000;

interface MergedCap {
  name: string;
  periodTotal: number;
  last30: number;
  prev30: number;
  week: number;
  prevWeek: number;
  byDay: Map<string, number>;
}

/** Sums several environments capability by capability (the "whole account" view). */
export function mergeEnvironments(envs: EnvironmentCost[]): MergedCap[] {
  const m = new Map<string, MergedCap>();
  for (const e of envs) {
    for (const c of e.capabilities) {
      const k = normalizeCapabilityName(c.name);
      const cur = m.get(k) ?? { name: c.name, periodTotal: 0, last30: 0, prev30: 0, week: 0, prevWeek: 0, byDay: new Map<string, number>() };
      cur.periodTotal += c.periodTotal;
      cur.week += c.week ?? 0;
      cur.prevWeek += c.prevWeek ?? 0;
      cur.last30 += c.last30 ?? 0;
      cur.prev30 += c.prev30 ?? 0;
      for (const d of c.daily) cur.byDay.set(d.day, (cur.byDay.get(d.day) ?? 0) + d.value);
      m.set(k, cur);
    }
  }
  return [...m.values()];
}

/** Official per-capability lookup for one scope (used to override estimates for the current tenant). */
export function officialLookup(envs: EnvironmentCost[]): Map<string, OfficialCapabilityCost> {
  const m = new Map<string, OfficialCapabilityCost>();
  for (const c of mergeEnvironments(envs)) {
    m.set(normalizeCapabilityName(c.name), { name: c.name, periodTotal: c.periodTotal, last30: c.last30, prev30: c.prev30 });
  }
  return m;
}

export interface OfficialModelResult {
  rows: CostRow[];
  total: number;
  cost30: number;
  prev30: number;
  totalSeries: CostTrendPoint[];
  runRate30: number | null;
}

/**
 * Cost model built ONLY from the Subscription API per-environment cost — used
 * when another tenant (or the whole account) is selected, where this tenant's
 * Grail data does not apply. Quantities and unit prices are not exposed by
 * that API, so they stay at 0 (the detail sheet shows cost and trends).
 */
/** Grail facts to attach to an official row (current tenant only). */
export interface GrailFacts { quantity: number; unitLabel: string; pricePerUnit: number; series?: CostTrendPoint[] }

export function buildOfficialModel(envs: EnvironmentCost[], grail?: Map<string, GrailFacts>): OfficialModelResult {
  const merged = mergeEnvironments(envs).filter((c) => c.periodTotal > 0 || c.last30 > 0 || c.prev30 > 0);
  const total = merged.reduce((s, c) => s + c.periodTotal, 0);
  const totalByDay = new Map<string, number>();
  const rows: CostRow[] = merged.map((c) => {
    const g = grail?.get(normalizeCapabilityName(c.name));
    // Daily SHAPE: official days when the API gives them, otherwise this
    // tenant's Grail trend (sparklines, spikes, day bars). Totals stay official.
    // Official cost per day + this tenant's billed quantity for the same UTC
    // day from Grail (the Subscription API exposes cost only).
    const qtyByDay = new Map<string, number>();
    for (const p of g?.series ?? []) {
      const day = new Date(p.timestamp).toISOString().slice(0, 10);
      qtyByDay.set(day, (qtyByDay.get(day) ?? 0) + p.quantity);
    }
    const official = [...c.byDay.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, cost]) => ({ timestamp: Date.parse(`${day}T00:00:00Z`), cost, quantity: qtyByDay.get(day) ?? 0 }));
    const series: CostTrendPoint[] = official.length ? official : g?.series ?? [];
    for (const p of series) {
      const day = new Date(p.timestamp).toISOString().slice(0, 10);
      totalByDay.set(day, (totalByDay.get(day) ?? 0) + p.cost);
    }
    const d = deltaOrNew(c.last30, c.prev30);
    return {
      capability: c.name,
      quantity: g?.quantity ?? 0,
      unitLabel: g?.unitLabel ?? "",
      pricePerUnit: g?.pricePerUnit ?? 0,
      cost: c.periodTotal,
      unmatched: false,
      domain: domainOf(c.name),
      share: total > 0 ? (c.periodTotal / total) * 100 : 0,
      cost30: c.last30,
      prev30: c.prev30,
      deltaPct: d.pct,
      isNew: d.isNew,
      series,
      official: true,
      week: c.week,
      prevWeek: c.prevWeek,
    };
  });
  rows.sort((a, b) => b.cost - a.cost);

  const totalSeries = [...totalByDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([day, cost]) => ({ timestamp: Date.parse(`${day}T00:00:00Z`), cost, quantity: 0 }));
  const todayStart = Math.floor(Date.now() / DAY) * DAY;
  const last7 = totalSeries.filter((p) => p.timestamp >= todayStart - 7 * DAY && p.timestamp < todayStart);
  // Official week total first (last 7 complete UTC days, Subscription API);
  // a day-split series is used only when the API itself returned daily values.
  const weekTotal = merged.reduce((s, c) => s + c.week, 0);
  const officialDaily = merged.some((c) => c.byDay.size > 0);
  // Sanity check: a 7-day run-rate far from the 30-day cost means the week
  // window is not reliable for this account — show nothing rather than a wrong number.
  const last30Total = merged.reduce((s, c) => s + c.last30, 0);
  const weekRate = (weekTotal / 7) * 30;
  const plausible = last30Total <= 0 || (weekRate >= last30Total / 3 && weekRate <= last30Total * 2);
  const runRate30 = weekTotal > 0
    ? plausible ? weekRate : null
    : officialDaily && last7.length >= 3 ? (last7.reduce((s, p) => s + p.cost, 0) / last7.length) * 30 : null;

  return {
    rows,
    total,
    cost30: rows.reduce((s, r) => s + (r.cost30 ?? 0), 0),
    prev30: rows.reduce((s, r) => s + (r.prev30 ?? 0), 0),
    totalSeries,
    runRate30,
  };
}
