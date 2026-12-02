import type { EnvironmentCost, EnvironmentCapabilityCost } from "../ui/app/constants/rateCard";

/**
 * Official cost PER ENVIRONMENT (tenant) of the account.
 *
 * Source: GET /sub/v3/accounts/{account}/subscriptions/{sub}/environments/cost
 * (scope account-uac-read). Response: data[] { environmentId, cost[] {
 * startTime, endTime, value, currencyCode, capabilityKey, capabilityName } }.
 * https://docs.dynatrace.com/docs/dynatrace-api/account-management-api/dynatrace-platform-subscription-api/cost/get-cost-environment
 *
 * Two field lessons shaped this module:
 *  1. Rows are NOT daily — the API returns the total of the requested window.
 *     So every figure the UI needs (billing period, last 30d, previous 30d,
 *     this week, last week) is requested as its OWN window.
 *  2. Paginated requests (page-key) failed on a customer account and lost
 *     data. Requests are therefore made PER ENVIRONMENT (environmentIds=…),
 *     which keeps each response to one small page. Environment ids come from
 *     a discovery call plus the optional environment list (account-env-read),
 *     which also provides friendly names.
 * https://docs.dynatrace.com/docs/dynatrace-api/account-management-api/environment-management-api/get-environments-api-v3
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

/** capabilityKey → { name, value, per-day values } for one environment and one window. */
type CapTotals = Map<string, { name: string; value: number; days: Map<string, number> }>;

const DAY = 86_400_000;
const MAX_PAGES = 60;
const MAX_REQUESTS = 240;
/**
 * The Account Management API rate-limits (HTTP 429) — field diagnostics showed
 * pages 6+ of a window and whole tenants failing with 429, which is what made
 * tenant totals far below Account Management. So: few parallel calls, big
 * pages (fewer calls) and retry with backoff on 429 / 5xx.
 */
const PARALLEL = 3;
const PAGE_SIZE = 1000;
const CHUNK = 14 * DAY;
const RETRIES = 6;

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

/** getJson with retry + exponential backoff on HTTP 429 (rate limit) and 5xx. */
function withRetry(getJson: GetJson): GetJson {
  return async (url, token) => {
    for (let i = 0; ; i++) {
      try {
        return await getJson(url, token);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (i >= RETRIES || !/HTTP (429|5\d\d)/.test(msg)) throw e;
        await sleep(Math.min(20_000, 1000 * 2 ** i) + Math.floor(Math.random() * 400));
      }
    }
  };
}

/** Set to false when the API rejects page-size, so later calls skip it. */
let pageSizeAccepted = true;

/** "HTTP 400: …" first — the URL in getJson's message pushed the status out of view. */
export function shortError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = /HTTP (\d{3})\s*:?\s*([\s\S]*)$/.exec(msg);
  return (m ? `HTTP ${m[1]}: ${m[2]}` : msg).replace(/\s+/g, " ").slice(0, 220);
}

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * Share of a cost row that falls inside the requested window. The API returns
 * every booking that OVERLAPS the window, not clipped to it — a 7-day request
 * came back with ~half of the 30-day cost. Rows with their own start/end are
 * prorated by overlap; rows without them are kept whole.
 */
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
    const day = String(r.startTime ?? "").slice(0, 10);
    if (day) cur.days.set(day, (cur.days.get(day) ?? 0) + v);
    caps.set(key, cur);
  }
  acc.set(envId, caps);
}

/**
 * One window, optionally filtered to one environment. Follows page-key while
 * it works; a failing later page keeps what was already received and is
 * reported back. Throws only when the FIRST page fails.
 */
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
    pageSizeAccepted = false; // API does not take page-size — continue with its default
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

/**
 * Official billing-period total of ONE environment from the aggregate cost
 * endpoint (GET /sub/v2/.../cost?environmentIds=…). This is the same source
 * that gives the correct whole-account total, so a tenant's total matches
 * Account Management even when the per-capability v3 windows are incomplete.
 * https://docs.dynatrace.com/docs/dynatrace-api/account-management-api/dynatrace-platform-subscription-api/cost/get-cost
 */
async function fetchEnvPeriodTotal(
  getJson: GetJson,
  v2Base: string,
  token: string,
  envId: string,
  from: number,
): Promise<number | null> {
  try {
    const res = (await getJson(`${v2Base}?environmentIds=${encodeURIComponent(envId)}`, token)) as { data?: CostRow[] } | CostRow[];
    const rows = Array.isArray(res) ? res : res.data ?? [];
    let total = 0;
    let n = 0;
    for (const r of rows) {
      const v = Number(r.value);
      const ts = Date.parse(String(r.startTime ?? r.endTime ?? ""));
      if (!isFinite(v) || (isFinite(ts) && ts < from)) continue;
      total += v;
      n++;
    }
    return n > 0 ? total : null;
  } catch {
    return null;
  }
}

/**
 * Makes per-capability period values add up to the official tenant total.
 * Shares come from the period windows when present, otherwise from the last 30 days.
 */
function reconcile(caps: EnvironmentCapabilityCost[], target: number | null): "v2" | "v3" | "v3-scaled" | "v30-shares" {
  if (target === null) return "v3";
  const sum = caps.reduce((s, c) => s + c.periodTotal, 0);
  if (sum > 0 && Math.abs(sum - target) <= target * 0.005) return "v3";
  const basis = sum > 0 ? (c: EnvironmentCapabilityCost) => c.periodTotal : (c: EnvironmentCapabilityCost) => c.last30;
  const base = caps.reduce((s, c) => s + basis(c), 0);
  if (base <= 0) return "v3";
  for (const c of caps) c.periodTotal = (basis(c) / base) * target;
  return sum > 0 ? "v3-scaled" : "v30-shares";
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

/** Every window on UTC day boundaries, so all of them are cut from the same daily series. */
function windows(periodFrom: string | undefined): Windows {
  const today = Math.floor(Date.now() / DAY) * DAY;
  const end = today + DAY; // includes today (partial)
  const p = periodFrom ? Date.parse(`${periodFrom.slice(0, 10)}T00:00:00Z`) : NaN;
  return {
    period: [isFinite(p) ? p : today - 29 * DAY, end],
    last30: [today - 29 * DAY, end],
    prev30: [today - 59 * DAY, today - 29 * DAY],
    // Complete UTC days only — a partial "today" would always read as a drop.
    week: [today - 7 * DAY, today],
    prevWeek: [today - 14 * DAY, today - 7 * DAY],
  };
}

/**
 * Daily cost per environment and capability over [from, to), requested in
 * 7-day chunks (all environments × chunks share one small worker pool).
 * A failing chunk is retried once and then reported; it never drops the rest.
 */
async function fetchDaily(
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
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetchWindow(getJson, base, token, a, b, id);
        if (r.warn) notes.push(`${id.slice(0, 8)} ${iso(a).slice(0, 10)} ${r.warn}`);
        return { id, caps: r.acc.get(id) };
      } catch (e) {
        if (attempt === 1) notes.push(`${id.slice(0, 8)} ${iso(a).slice(0, 10)} failed (${shortError(e)})`);
        else await new Promise((res) => setTimeout(res, 1500));
      }
    }
    return { id, caps: undefined as CapTotals | undefined };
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

/** Sum of the days inside [from, to). */
function sumDays(days: Map<string, number>, [from, to]: [number, number]): number {
  let s = 0;
  for (const [d, x] of days) {
    const t = Date.parse(`${d}T00:00:00Z`);
    if (t >= from && t < to) s += x;
  }
  return s;
}

/** Per-capability totals for every window, all cut from the same daily series. */
function assemble(caps: CapTotals | undefined, W: Windows): EnvironmentCapabilityCost[] {
  const out: EnvironmentCapabilityCost[] = [];
  const dailyFrom = W.prev30[0];
  for (const [key, c] of caps ?? []) {
    const daily = [...c.days.entries()]
      .filter(([d]) => Date.parse(`${d}T00:00:00Z`) >= dailyFrom)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, value]) => ({ day, value }));
    out.push({
      key,
      name: c.name,
      periodTotal: sumDays(c.days, W.period),
      last30: sumDays(c.days, W.last30),
      prev30: sumDays(c.days, W.prev30),
      week: sumDays(c.days, W.week),
      prevWeek: sumDays(c.days, W.prevWeek),
      daily,
    });
  }
  return out.filter((c) => c.periodTotal || c.last30 || c.prev30).sort((a, b) => b.periodTotal - a.periodTotal);
}

const k = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0));

export async function fetchEnvironmentCosts(
  getJson: GetJson,
  apiBase: string,
  accountId: string,
  subId: string,
  token: string,
  periodFrom: string | undefined,
): Promise<{ environments: EnvironmentCost[]; diag: string }> {
  const base = `${apiBase}/sub/v3/accounts/${accountId}/subscriptions/${subId}/environments/cost`;
  const v2Base = `${apiBase}/sub/v2/accounts/${accountId}/subscriptions/${subId}/cost`;
  const W = windows(periodFrom);
  const notes: string[] = [];
  getJson = withRetry(getJson);
  pageSizeAccepted = true;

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

  // 2) One daily series per environment covering the billing period and the last 60 days.
  //    Many tenants × a long period would be too many requests: then only the last 60 days are
  //    read per day, and the period total comes from the aggregate endpoint (step 3).
  const fullFrom = Math.min(W.period[0], W.prev30[0]);
  const tooMany = ids.length * Math.ceil((W.period[1] - fullFrom) / CHUNK) > MAX_REQUESTS;
  const from = tooMany ? W.prev30[0] : fullFrom;
  if (tooMany) notes.push("many tenants: daily detail limited to the last 60 days");
  const daily = await fetchDaily(getJson, base, token, ids, from, W.period[1], notes);

  // 3) Official period total per environment (aggregate endpoint, same source as the account total).
  const rawTotals = await pool(ids.map((id) => () => fetchEnvPeriodTotal(getJson, v2Base, token, id, W.period[0])));
  // If every tenant got the SAME total, the environment filter was ignored (account total) — don't use it.
  const known = rawTotals.filter((v): v is number => v !== null);
  const filterIgnored = ids.length > 1 && known.length === ids.length && known.every((v) => Math.abs(v - known[0]) < 0.01);
  if (filterIgnored) notes.push("aggregate endpoint ignored environmentIds — using the daily series");
  const officialTotals = filterIgnored ? rawTotals.map(() => null) : rawTotals;

  const perEnv: string[] = [];
  const environments: EnvironmentCost[] = ids.map((id, idx) => {
    const capabilities = assemble(daily.get(id), W);
    const dailySum = capabilities.reduce((s, c) => s + c.periodTotal, 0);
    const src = reconcile(capabilities, officialTotals[idx]);
    perEnv.push(`${id.slice(0, 8)}: daily ${k(dailySum)} / aggregate ${officialTotals[idx] === null ? "n/a" : k(officialTotals[idx] as number)} → ${src}`);
    return {
      environmentId: id,
      name: list.get(id)?.name,
      url: list.get(id)?.url,
      total: capabilities.reduce((s, c) => s + c.periodTotal, 0),
      capabilities,
    };
  });
  environments.sort((a, b) => b.total - a.total);

  const chunks = Math.ceil((W.period[1] - from) / CHUNK);
  const parts = [
    `${environments.length} tenant(s)`,
    list.size ? "names via account-env-read" : "no names (account-env-read not granted)",
    `${chunks} × 14-day windows per tenant${pageSizeAccepted ? "" : " (default page size)"}`,
    perEnv.join("; "),
  ];
  if (notes.length) parts.push(`warnings: ${notes.slice(0, 4).join(" | ")}${notes.length > 4 ? ` (+${notes.length - 4})` : ""}`);
  return { environments, diag: parts.join("; ") };
}
