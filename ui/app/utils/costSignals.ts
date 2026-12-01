/**
 * Domain grouping + automatic cost signals for the Cost Cockpit.
 *
 * Pure functions only — no queries. Everything here derives from the cost
 * model (useCostModel), which reads dt.system.events billing usage events
 * (~0 GB scanned) that the Billing tab already loads, so the signals add
 * no Grail cost at all.
 */
import type { StringKey } from "../i18n/strings";

export type CostDomain = "data" | "infra" | "dem" | "platform" | "other";

export const DOMAIN_ORDER: CostDomain[] = ["data", "infra", "dem", "platform", "other"];

/** Domain label keys (translated through t()). */
export const DOMAIN_LABEL: Record<CostDomain, StringKey> = {
  data: "cockpit.domain.data",
  infra: "cockpit.domain.infra",
  dem: "cockpit.domain.dem",
  platform: "cockpit.domain.platform",
  other: "cockpit.domain.other",
};

/** Which business area a capability's cost belongs to. */
export function domainOf(capability: string): CostDomain {
  const c = capability.toLowerCase();
  if (/^(log management|traces|metrics|events|business events|bizevents|files)/.test(c)) return "data";
  if (/(full-stack|infrastructure monitoring|foundation|kubernetes|code monitoring|mainframe|runtime|application security|security posture|threat|vulnerab|host)/.test(c)) return "infra";
  if (/(real user|session replay|browser monitor|http monitor|synthetic|mobile)/.test(c)) return "dem";
  if (/(appengine|automation|workflow|ai |davis|copilot|platform)/.test(c)) return "platform";
  return "other";
}

export type Severity = "critical" | "warning" | "info" | "positive";

export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2, positive: 3 };

export interface CostSignal {
  id: string;
  severity: Severity;
  /** Capability this signal points to; null = environment-wide. */
  capability: string | null;
  titleKey: StringKey;
  bodyKey: StringKey;
  vars: Record<string, string | number>;
  /** Money impact used to order signals of equal severity. */
  impact: number;
}

/** Minimal shape the signal engine needs from a cost row. */
export interface SignalInput {
  capability: string;
  cost: number;
  share: number; // 0..100
  deltaPct: number | null;
  isNew: boolean;
  cost30: number | null;
  prev30: number | null;
  /** Daily cost points (chronological). */
  daily: number[];
}

/** Thresholds — kept together so they are easy to tune and to document. */
export const THRESHOLDS = {
  growthCritical: 50, // % vs previous 30d
  growthWarning: 15,
  drop: -15,
  concentration: 40, // % of total
  spikeFactor: 1.8, // last full day vs median of previous days
  minShareForSignal: 1, // ignore growth on capabilities below 1% of the bill
} as const;

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Per-capability signal severity (worst one), used for badges on rows/flow nodes. */
export function capabilitySeverity(signals: CostSignal[], capability: string): Severity | null {
  let best: Severity | null = null;
  for (const s of signals) {
    if (s.capability !== capability) continue;
    if (best === null || SEVERITY_RANK[s.severity] < SEVERITY_RANK[best]) best = s.severity;
  }
  return best;
}

/**
 * Builds the signal list. Rules (all relative, so they work for any bill size):
 *  - growth ≥ 50% vs previous 30d        → critical
 *  - growth ≥ 15%                        → warning
 *  - capability billed now, not before   → warning ("new")
 *  - one capability ≥ 40% of the bill    → info (concentration)
 *  - last full day ≥ 1.8× daily median   → warning (spike)
 *  - drop ≤ -15%                         → positive
 *  - environment total ±15% and run-rate acceleration
 */
type Fmt = { pct: (v: number) => string; money: (v: number) => string };
type Env = { cost30: number | null; prev30: number | null; runRate30: number | null };

function envSignals(env: Env, f: Fmt): CostSignal[] {
  const out: CostSignal[] = [];
  if (env.cost30 !== null && env.prev30 !== null && env.prev30 > 1) {
    const d = ((env.cost30 - env.prev30) / env.prev30) * 100;
    const diff = env.cost30 - env.prev30;
    if (d >= THRESHOLDS.growthWarning) {
      out.push({
        id: "env-growth", severity: d >= THRESHOLDS.growthCritical ? "critical" : "warning", capability: null,
        titleKey: "cockpit.sig.envGrowth.title", bodyKey: "cockpit.sig.envGrowth.body",
        vars: { pct: f.pct(d), diff: f.money(diff) }, impact: diff,
      });
    } else if (d <= THRESHOLDS.drop) {
      out.push({
        id: "env-drop", severity: "positive", capability: null,
        titleKey: "cockpit.sig.envDrop.title", bodyKey: "cockpit.sig.envDrop.body",
        vars: { pct: f.pct(d), diff: f.money(-diff) }, impact: -diff,
      });
    }
  }
  const { runRate30, cost30 } = env;
  if (runRate30 !== null && cost30 !== null && cost30 > 1 && runRate30 > cost30 * 1.15) {
    out.push({
      id: "env-runrate", severity: "warning", capability: null,
      titleKey: "cockpit.sig.runRate.title", bodyKey: "cockpit.sig.runRate.body",
      vars: { runRate: f.money(runRate30), cost30: f.money(cost30) }, impact: runRate30 - cost30,
    });
  }
  return out;
}

/** New charge, growth or drop vs the previous 30 days. */
function trendSignal(r: SignalInput, f: Fmt): CostSignal | null {
  if (r.isNew) {
    return {
      id: `new-${r.capability}`, severity: "warning", capability: r.capability,
      titleKey: "cockpit.sig.new.title", bodyKey: "cockpit.sig.new.body",
      vars: { cap: r.capability, cost: f.money(r.cost30 ?? r.cost) }, impact: r.cost30 ?? r.cost,
    };
  }
  if (r.deltaPct === null || r.share < THRESHOLDS.minShareForSignal) return null;
  const diff = (r.cost30 ?? 0) - (r.prev30 ?? 0);
  if (r.deltaPct >= THRESHOLDS.growthWarning) {
    return {
      id: `growth-${r.capability}`,
      severity: r.deltaPct >= THRESHOLDS.growthCritical ? "critical" : "warning",
      capability: r.capability,
      titleKey: "cockpit.sig.growth.title", bodyKey: "cockpit.sig.growth.body",
      vars: { cap: r.capability, pct: f.pct(r.deltaPct), diff: f.money(diff) }, impact: diff,
    };
  }
  if (r.deltaPct <= THRESHOLDS.drop) {
    return {
      id: `drop-${r.capability}`, severity: "positive", capability: r.capability,
      titleKey: "cockpit.sig.drop.title", bodyKey: "cockpit.sig.drop.body",
      vars: { cap: r.capability, pct: f.pct(r.deltaPct), diff: f.money(-diff) }, impact: -diff,
    };
  }
  return null;
}

/** Last FULL day (the final point is today, still partial) vs the median of the days before. */
function spikeSignal(r: SignalInput, f: Fmt): CostSignal | null {
  if (r.daily.length < 6 || r.share < THRESHOLDS.minShareForSignal) return null;
  const full = r.daily.slice(0, -1);
  const last = full[full.length - 1];
  const base = median(full.slice(0, -1));
  if (base <= 0 || last < base * THRESHOLDS.spikeFactor) return null;
  return {
    id: `spike-${r.capability}`, severity: "warning", capability: r.capability,
    titleKey: "cockpit.sig.spike.title", bodyKey: "cockpit.sig.spike.body",
    vars: { cap: r.capability, factor: (last / base).toFixed(1), last: f.money(last), base: f.money(base) },
    impact: last - base,
  };
}

function concentrationSignal(r: SignalInput): CostSignal | null {
  if (r.share < THRESHOLDS.concentration) return null;
  return {
    id: `conc-${r.capability}`, severity: "info", capability: r.capability,
    titleKey: "cockpit.sig.concentration.title", bodyKey: "cockpit.sig.concentration.body",
    vars: { cap: r.capability, share: r.share.toFixed(0) }, impact: r.cost,
  };
}

export function buildSignals(
  rows: SignalInput[],
  env: Env,
  pct: (v: number) => string,
  money: (v: number) => string,
): CostSignal[] {
  const f: Fmt = { pct, money };
  const out = envSignals(env, f);
  for (const r of rows) {
    for (const s of [trendSignal(r, f), concentrationSignal(r), spikeSignal(r, f)]) if (s) out.push(s);
  }
  return out.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.impact - a.impact);
}
