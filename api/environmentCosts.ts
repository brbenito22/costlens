import type { EnvironmentCost, EnvironmentCapabilityCost } from "../ui/app/constants/rateCard";

/**
 * Official cost PER ENVIRONMENT (tenant) of the account.
 *
 * Two Account Management endpoints, each used for what it does reliably:
 *
 *  1. TOTALS — GET /sub/v2/accounts/{acc}/subscriptions/{sub}/cost?environmentIds={env}
 *     One call per tenant, no pagination, rows split by date. This is the
 *     same source as the whole-account total, so every tenant window
 *     (billing period, last 30d, previous 30d, weeks) matches Account
 *     Management exactly.
 *     https://docs.dynatrace.com/docs/dynatrace-api/account-management-api/dynatrace-platform-subscription-api/cost/get-cost
 *
 *  2. CAPABILITY SPLIT — GET /sub/v3/.../environments/cost (per capability)
 *     Only the last 60 days, in 14-day windows with large pages. Each day's
 *     capability values are scaled to that day's official total, so the split
 *     always adds up to the official number.
 *     https://docs.dynatrace.com/docs/dynatrace-api/account-management-api/dynatrace-platform-subscription-api/cost/get-cost-environment
 *
 * Field lessons behind this design:
 *  - The API rate-limits (HTTP 429). Dropped pages silently lowered totals,
 *    so calls are retried with backoff — but always within a global time
 *    budget, because a function that times out loses everything.
 *  - Long paginated v3 windows came back incomplete; v2 per tenant does not paginate.
 */

type GetJson = (url: string, token: string) => Promise<unknown>;

interface CostRow {
  startTime?: string;
  endTime?: string;
  value?: number;
  capabilityKey?: string;
  capabilityName?: string;
}
type Page = { data?: Array<{ environmentId?: string; cost?: CostRow[] }>; nextPageKey?: string };

/** capabilityKey → { name, value, per-day values } for one environment. */
type CapTotals = Map<string, { name: string; value: number; days: Map<string, number> }>;

const DAY = 86_400_000;
const MAX_PAGES = 30;
const PARALLEL = 3;
const PAGE_SIZE = 1000;
const CHUNK = 14 * DAY;
const RETRIES = 5;
/** Per-run time budget for the whole function (app functions have a hard runtime limit). */
export const RUN_BUDGET_MS = 75_000;

// ── Time budget shared by every Account Management call of one function run ──
let deadline = Number.POSITIVE_INFINITY;
/** Sets the time budget (ms from now) for all retries in this run. */
export function setDeadline(msFromNow: number): void {
  deadline = Date.now() + msFromNow;
}
export const timeLeft = () => deadline - Date.now();

/** Backoff before retry `attempt`, or null when out of retries / out of time. */
export function retryDelay(attempt: number, retryAfterSec?: number): number | null {
  if (attempt >= RETRIES) return null;
  const base = retryAfterSec && retryAfterSec > 0 ? retryAfterSec * 1000 : 800 * 2 ** attempt;
  const wait = Math.min(8_000, base) + Math.floor(Math.random() * 300);
  return timeLeft() - wait > 3_000 ? wait : null;
}

/** "HTTP 400: …" first — the URL in getJson's message pushed the status out of view. */
export function shortError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = /HTTP (\d{3})\s*:?\s*([\s\S]*)$/.exec(msg);
  return (m ? `HTTP ${m[1]}: ${m[2]}` : msg).replace(/\s+/g, " ").slice(0, 220);
}

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const dayKey = (raw: unknown) => String(raw ?? "").slice(0, 10);
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** Share of a cost row inside [from, to): bookings overlapping the window are not clipped by the API. */
function overlapShare(r: CostRow, from: number, to: number): number {
  const a = Date.parse(String(r.startTime ?? ""));
  const b = Date.parse(String(r.endTime ?? ""));
  if (!isFinite(a) || !isFinite(b) || b <= a) return 1;
  const ov = Math.min(b, to) - Math.max(a, from);
  return ov <= 0 ? 0 : Math.min(1, ov / (b - a));
}

function add(acc: Map<string, CapTotals>, envId: string, rows: CostRow[], from: number, to: number) {
  const caps: CapTotals = acc.get(envId) ?? new Map();
  for (const r of rows) {
    const v = Number(r.value) * overlapShare(r, from, to);
    if (!isFinite(v) || v === 0) continue;
    const key = String(r.capabilityKey ?? r.capabilityName ?? "unknown");
    const cur = caps.get(key) ?? { name: String(r.capabilityName ?? r.capabilityKey ?? "Unknown"), value: 0, days: new Map<string, number>() };
    cur.value += v;
    const day = dayKey(r.startTime);
    if (day) cur.days.set(day, (cur.days.get(day) ?? 0) + v);
    caps.set(key, cur);
  }
  acc.set(envId, caps);
}

let pageSizeAccepted = true;

/** One v3 window, optionally for one environment. Follows page-key; a failing later page is reported. */
async function fetchWindow(
  getJson: GetJson,
  base: string,
  token: string,
  from: number,
  to: number,
  envId?: string,
): Promise<{ acc: Map<string, CapTotals>; warn: string | null }> {
  const acc = new Map<string, CapTotals>();
  const q = `startTime=${encodeURIComponent(iso(from))}&endTime=${encodeURIComponent(iso(to))}${envId ? `&environmentIds=${encodeURIComponent(envId)}` : ""}`;
  const eat = (p: Page) => {
    for (const e of p.data ?? []) if (e.environmentId) add(acc, e.environmentId, e.cost ?? [], from, to);
    return p.nextPageKey ?? undefined;
  };
  let first: Page;
  try {
    first = (await getJson(`${base}?${q}${pageSizeAccepted ? `&page-size=${PAGE_SIZE}` : ""}`, token)) as Page;
  } catch (e) {
    if (!pageSizeAccepted || !/HTTP 400/.test(e instanceof Error ? e.message : String(e))) throw e;
    pageSizeAccepted = false; // API does not take page-size — use its default
    first = (await getJson(`${base}?${q}`, token)) as Page;
  }
  let key = eat(first);
  for (let i = 1; i < MAX_PAGES && key; i++) {
    const k = encodeURIComponent(key);
    let next: string | undefined;
    let ok = false;
    let last: unknown = null;
    for (const url of [`${base}?page-key=${k}`, `${base}?${q}&page-key=${k}`]) {
      try {
        next = eat((await getJson(url, token)) as Page);
        ok = true;
        break;
      } catch (e) {
        last = e;
      }
    }
    if (!ok) return { acc, warn: `page ${i + 1} failed (${shortError(last)})` };
    key = next;
  }
  return { acc, warn: null };
}

/** Official daily totals of one environment (v2, no pagination). Null when unavailable. */
async function fetchEnvDaily(getJson: GetJson, v2Base: string, token: string, envId: string): Promise<Map<string, number> | null> {
  const res = (await getJson(`${v2Base}?environmentIds=${encodeURIComponent(envId)}`, token)) as { data?: CostRow[] } | CostRow[];
  const rows = Array.isArray(res) ? res : res.data ?? [];
  const days = new Map<string, number>();
  for (const r of rows) {
    const v = Number(r.value);
    const d = dayKey(r.startTime ?? r.endTime);
    if (isFinite(v) && d) days.set(d, (days.get(d) ?? 0) + v);
  }
  return days.size ? days : null;
}

/** Optional friendly names + urls (account-env-read). Empty map when not permitted. */
async function fetchEnvList(getJson: GetJson, apiBase: string, accountId: string, token: string) {
  const out = new Map<string, { name: string; url?: string }>();
  try {
    let page: string | undefined;
    for (let i = 0; i < 10; i++) {
      const url = `${apiBase}/env/v3/accounts/${accountId}/environments?page-size=500${page ? `&page=${encodeURIComponent(page)}` : ""}`;
      const res = (await getJson(url, token)) as {
        records?: Array<{ environmentUuid?: string; friendlyName?: string; urlAlias?: string; url?: string; state?: string }>;
        nextPageKey?: string;
      };
      for (const r of res.records ?? []) {
        if (r.environmentUuid && r.state !== "DELETED") out.set(r.environmentUuid, { name: r.friendlyName || r.urlAlias || r.environmentUuid, url: r.url });
      }
      page = res.nextPageKey;
      if (!page) break;
    }
  } catch {
    /* scope not granted — ids are shown instead */
  }
  return out;
}

/** Runs async jobs with a small concurrency limit (polite to the Account Management API). */
async function pool<T>(jobs: Array<() => Promise<T>>): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, jobs.length) }, worker));
  return out;
}

interface Windows {
  period: [number, number];
  last30: [number, number];
  prev30: [number, number];
  week: [number, number];
  prevWeek: [number, number];
}

/** Every window on UTC day boundaries. */
function windows(periodFrom: string | undefined): Windows {
  const today = Math.floor(Date.now() / DAY) * DAY;
  const end = today + DAY; // includes today (partial)
  const p = periodFrom ? dayMs(periodFrom.slice(0, 10)) : NaN;
  return {
    period: [isFinite(p) ? p : today - 29 * DAY, end],
    // 30 complete days ending yesterday — Account Management's "Last 0-30 days".
    last30: [today - 30 * DAY, today],
    prev30: [today - 60 * DAY, today - 30 * DAY],
    // Complete UTC days only — a partial "today" would always read as a drop.
    week: [today - 7 * DAY, today],
    prevWeek: [today - 14 * DAY, today - 7 * DAY],
  };
}

function sumDays(days: Map<string, number>, [from, to]: [number, number]): number {
  let s = 0;
  for (const [d, x] of days) {
    const t = dayMs(d);
    if (t >= from && t < to) s += x;
  }
  return s;
}

/** Capability split of the last 60 days per environment (v3, 14-day windows). */
async function fetchSplit(
  getJson: GetJson,
  base: string,
  token: string,
  ids: string[],
  from: number,
  to: number,
  notes: string[],
): Promise<Map<string, CapTotals>> {
  const chunks: Array<[number, number]> = [];
  for (let a = from; a < to; a += CHUNK) chunks.push([a, Math.min(a + CHUNK, to)]);
  const one = async (id: string, a: number, b: number) => {
    try {
      const r = await fetchWindow(getJson, base, token, a, b, id);
      if (r.warn) notes.push(`${id.slice(0, 8)} ${iso(a).slice(0, 10)} ${r.warn}`);
      return { id, caps: r.acc.get(id) };
    } catch (e) {
      notes.push(`${id.slice(0, 8)} ${iso(a).slice(0, 10)} split failed (${shortError(e)})`);
      return { id, caps: undefined as CapTotals | undefined };
    }
  };
  const results = await pool(ids.flatMap((id) => chunks.map(([a, b]) => () => one(id, a, b))));
  const out = new Map<string, CapTotals>();
  for (const { id, caps } of results) {
    const into: CapTotals = out.get(id) ?? new Map();
    for (const [k, c] of caps ?? []) {
      const cur = into.get(k) ?? { name: c.name, value: 0, days: new Map<string, number>() };
      cur.value += c.value;
      for (const [d, x] of c.days) cur.days.set(d, (cur.days.get(d) ?? 0) + x);
      into.set(k, cur);
    }
    out.set(id, into);
  }
  return out;
}

/** True when the totals come per day (most of the last 60 days present), not as larger bookings. */
function isDaily(official: Map<string, number>, from: number): boolean {
  let n = 0;
  for (const d of official.keys()) if (dayMs(d) >= from) n++;
  return n >= 30;
}

/**
 * Capability rows whose values add up to the official daily totals:
 * each split day is scaled to that day's official total; days before the
 * split window are distributed by the capability shares of the split window.
 */
function assemble(split: CapTotals | undefined, official: Map<string, number> | null, W: Windows): EnvironmentCapabilityCost[] {
  const caps = [...(split ?? (new Map() as CapTotals)).entries()].map(([key, c]) => ({ key, name: c.name, days: new Map(c.days) }));
  const splitFrom = W.prev30[0];

  if (official && isDaily(official, splitFrom)) {
    if (caps.length === 0) caps.push({ key: "all", name: "All capabilities (split unavailable)", days: new Map() });
    // Shares of the split window (before scaling) for days the split does not cover.
    const share = new Map(caps.map((c) => [c.key, [...c.days.values()].reduce((s, x) => s + x, 0)]));
    const shareTotal = [...share.values()].reduce((s, x) => s + x, 0);
    const sumByDay = new Map<string, number>();
    for (const c of caps) for (const [d, x] of c.days) sumByDay.set(d, (sumByDay.get(d) ?? 0) + x);
    // Split days → scaled to the official total of the same day.
    for (const c of caps) for (const [d, x] of c.days) {
      const s = sumByDay.get(d) ?? 0;
      c.days.set(d, s > 0 ? (x / s) * (official.get(d) ?? 0) : 0);
    }
    // Official days without split rows (older than 60 days, or a failed window) → by shares.
    for (const [d, v] of official) {
      if (sumByDay.get(d)) continue;
      for (const c of caps) {
        const f = shareTotal > 0 ? (share.get(c.key) ?? 0) / shareTotal : 1 / caps.length;
        c.days.set(d, (c.days.get(d) ?? 0) + v * f);
      }
    }
  }

  return caps
    .map((c) => ({
      key: c.key,
      name: c.name,
      periodTotal: sumDays(c.days, W.period),
      last30: sumDays(c.days, W.last30),
      prev30: sumDays(c.days, W.prev30),
      week: sumDays(c.days, W.week),
      prevWeek: sumDays(c.days, W.prevWeek),
      daily: [...c.days.entries()]
        .filter(([d]) => dayMs(d) >= splitFrom)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([day, value]) => ({ day, value })),
    }))
    .filter((c) => c.periodTotal || c.last30 || c.prev30)
    .sort((a, b) => b.periodTotal - a.periodTotal);
}

const kfmt = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0));

export async function fetchEnvironmentCosts(
  getJsonRaw: GetJson,
  apiBase: string,
  accountId: string,
  subId: string,
  token: string,
  periodFrom: string | undefined,
): Promise<{ environments: EnvironmentCost[]; diag: string }> {
  const getJson = getJsonRaw; // the caller's getJson retries 429 / 5xx inside the time budget
  pageSizeAccepted = true;
  const base = `${apiBase}/sub/v3/accounts/${accountId}/subscriptions/${subId}/environments/cost`;
  const v2Base = `${apiBase}/sub/v2/accounts/${accountId}/subscriptions/${subId}/cost`;
  const W = windows(periodFrom);
  const notes: string[] = [];

  // 1) Environment ids: environment list (optional scope) + one short discovery call.
  const list = await fetchEnvList(getJson, apiBase, accountId, token);
  let discovery = new Map<string, CapTotals>();
  try {
    discovery = (await fetchWindow(getJson, base, token, W.week[0], W.week[1])).acc;
  } catch (e) {
    notes.push(`discovery failed (${shortError(e)})`);
  }
  const ids = [...new Set([...discovery.keys(), ...list.keys()])];
  if (ids.length === 0) return { environments: [], diag: `no tenants returned — ${notes.join(" | ") || "empty response"}` };

  // 2) Official daily totals per tenant (one v2 call each) — these ARE the Account Management numbers.
  const officialRaw = await pool(ids.map((id) => async () => {
    try {
      return await fetchEnvDaily(getJson, v2Base, token, id);
    } catch (e) {
      notes.push(`${id.slice(0, 8)} totals failed (${shortError(e)})`);
      return null;
    }
  }));
  // Same totals for every tenant = the environment filter was ignored (account total) — don't use it.
  const sums = officialRaw.map((m) => (m ? [...m.values()].reduce((s, x) => s + x, 0) : null));
  const ignored = ids.length > 1 && sums.every((s) => s !== null && Math.abs(s - (sums[0] as number)) < 0.01);
  if (ignored) notes.push("totals endpoint ignored environmentIds — using the capability split only");
  const official = ignored ? officialRaw.map(() => null) : officialRaw;

  // 3) Capability split, last 60 days only.
  const split = await fetchSplit(getJson, base, token, ids, W.prev30[0], W.period[1], notes);

  const perEnv: string[] = [];
  const environments: EnvironmentCost[] = ids.map((id, idx) => {
    const capabilities = assemble(split.get(id), official[idx], W);
    const total = capabilities.reduce((s, c) => s + c.periodTotal, 0);
    perEnv.push(`${id.slice(0, 8)}: period ${kfmt(total)} (${!official[idx] ? "split only" : isDaily(official[idx] as Map<string, number>, W.prev30[0]) ? "official daily totals" : "totals not per day, split only"}, ${split.get(id)?.size ?? 0} capabilities)`);
    return { environmentId: id, name: list.get(id)?.name, url: list.get(id)?.url, total, capabilities };
  });
  environments.sort((a, b) => b.total - a.total);

  const parts = [
    `${environments.length} tenant(s)`,
    list.size ? "names via account-env-read" : "no names (account-env-read not granted)",
    perEnv.join("; "),
  ];
  if (!pageSizeAccepted) parts.push("default page size");
  if (notes.length) parts.push(`warnings: ${notes.slice(0, 4).join(" | ")}${notes.length > 4 ? ` (+${notes.length - 4})` : ""}`);
  return { environments, diag: parts.join("; ") };
}
