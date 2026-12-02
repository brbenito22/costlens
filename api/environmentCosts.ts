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
const MAX_PAGES = 20;
const PARALLEL = 4;
const CHUNK = 30 * DAY;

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
  let key = eat((await getJson(`${base}?${q}`, token)) as Page);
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
 * Long windows are not reliable on this endpoint: a billing period of several
 * months came back LOWER than the same tenant's last 30 days (field report).
 * The period is therefore requested in chunks of at most 30 days and summed —
 * the same window size that returns correct values for "last 30 days".
 */
async function fetchChunked(
  getJson: GetJson,
  base: string,
  token: string,
  from: number,
  to: number,
  envId?: string,
): Promise<{ acc: Map<string, CapTotals>; warn: string | null }> {
  const acc = new Map<string, CapTotals>();
  const warns: string[] = [];
  for (let a = from; a < to; a += CHUNK) {
    const b = Math.min(a + CHUNK, to);
    let r: { acc: Map<string, CapTotals>; warn: string | null } | null = null;
    for (let attempt = 0; attempt < 2 && !r; attempt++) {
      try {
        r = await fetchWindow(getJson, base, token, a, b, envId);
      } catch (e) {
        if (attempt === 1) warns.push(`chunk ${iso(a).slice(0, 10)} failed (${shortError(e)})`);
        else await new Promise((res) => setTimeout(res, 1500));
      }
    }
    if (!r) continue; // one failing chunk must not zero the whole period
    if (r.warn) warns.push(r.warn);
    for (const [env, caps] of r.acc) {
      const into: CapTotals = acc.get(env) ?? new Map();
      for (const [k, c] of caps) {
        const cur = into.get(k) ?? { name: c.name, value: 0, days: new Map<string, number>() };
        cur.value += c.value;
        for (const [d, x] of c.days) cur.days.set(d, (cur.days.get(d) ?? 0) + x);
        into.set(k, cur);
      }
      acc.set(env, into);
    }
  }
  return { acc, warn: warns.length ? warns.join("; ") : null };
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

function windows(periodFrom: string | undefined): Windows {
  const now = Date.now();
  const today = Math.floor(now / DAY) * DAY;
  const p = periodFrom ? Date.parse(`${periodFrom.slice(0, 10)}T00:00:00Z`) : now - 30 * DAY;
  return {
    period: [isFinite(p) ? p : now - 30 * DAY, now],
    last30: [now - 30 * DAY, now],
    prev30: [now - 60 * DAY, now - 30 * DAY],
    // Complete UTC days only — a partial "today" would always read as a drop.
    week: [today - 7 * DAY, today],
    prevWeek: [today - 14 * DAY, today - 7 * DAY],
  };
}

/** Per-capability totals for every window, with daily values only when the API returned day-split rows. */
function assemble(per: Record<keyof Windows, CapTotals | undefined>): EnvironmentCapabilityCost[] {
  const keys = new Set<string>();
  for (const w of Object.values(per)) for (const k of w?.keys() ?? []) keys.add(k);
  const out: EnvironmentCapabilityCost[] = [];
  for (const k of keys) {
    const v = (w: keyof Windows) => per[w]?.get(k)?.value ?? 0;
    const name = per.period?.get(k)?.name ?? per.last30?.get(k)?.name ?? k;
    const days = new Map<string, number>();
    for (const w of [per.prev30, per.last30]) for (const [d, x] of w?.get(k)?.days ?? []) days.set(d, (days.get(d) ?? 0) + x);
    const daily = days.size >= 7 ? [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, value]) => ({ day, value })) : [];
    out.push({ key: k, name, periodTotal: v("period"), last30: v("last30"), prev30: v("prev30"), week: v("week"), prevWeek: v("prevWeek"), daily });
  }
  return out.sort((a, b) => b.periodTotal - a.periodTotal);
}

export async function fetchEnvironmentCosts(
  getJson: GetJson,
  apiBase: string,
  accountId: string,
  subId: string,
  token: string,
  periodFrom: string | undefined,
): Promise<{ environments: EnvironmentCost[]; diag: string }> {
  const base = `${apiBase}/sub/v3/accounts/${accountId}/subscriptions/${subId}/environments/cost`;
  const W = windows(periodFrom);
  const notes: string[] = [];

  // 1) Discover environment ids: environment list (optional scope) + one last-30-days call.
  const list = await fetchEnvList(getJson, apiBase, accountId, token);
  let discovery = new Map<string, CapTotals>();
  try {
    const d = await fetchWindow(getJson, base, token, W.last30[0], W.last30[1]);
    discovery = d.acc;
    if (d.warn) notes.push(`discovery ${d.warn}`);
  } catch (e) {
    notes.push(`discovery failed (${shortError(e)})`);
  }
  const ids = [...new Set([...discovery.keys(), ...list.keys()])];
  if (ids.length === 0) return { environments: [], diag: `no tenants returned — ${notes.join(" | ") || "empty response"}` };

  // 2) Every window, per environment (small single-page responses).
  const names = Object.keys(W) as Array<keyof Windows>;
  const jobs = ids.flatMap((id) =>
    names.map((w) => async () => {
      try {
        const r = w === "period"
          ? await fetchChunked(getJson, base, token, W.period[0], W.period[1], id)
          : await fetchWindow(getJson, base, token, W[w][0], W[w][1], id);
        if (r.warn) notes.push(`${w}/${id.slice(0, 8)} ${r.warn}`);
        return { id, w, caps: r.acc.get(id) };
      } catch (e) {
        notes.push(`${w}/${id.slice(0, 8)} failed (${shortError(e)})`);
        return { id, w, caps: undefined as CapTotals | undefined };
      }
    }),
  );
  const results = await pool(jobs);
  const v2Base = `${apiBase}/sub/v2/accounts/${accountId}/subscriptions/${subId}/cost`;
  const officialTotals = await pool(ids.map((id) => () => fetchEnvPeriodTotal(getJson, v2Base, token, id, W.period[0])));
  const sources: Record<string, number> = {};

  const environments: EnvironmentCost[] = ids.map((id, idx) => {
    const per = {} as Record<keyof Windows, CapTotals | undefined>;
    for (const r of results) if (r.id === id) per[r.w] = r.caps;
    per.last30 = per.last30 ?? discovery.get(id); // fall back to discovery data
    const capabilities = assemble(per);
    const src = reconcile(capabilities, officialTotals[idx]);
    sources[src] = (sources[src] ?? 0) + 1;
    return {
      environmentId: id,
      name: list.get(id)?.name,
      url: list.get(id)?.url,
      total: capabilities.reduce((s, c) => s + c.periodTotal, 0),
      capabilities,
    };
  });
  environments.sort((a, b) => b.total - a.total);

  const parts = [
    `${environments.length} tenant(s)`,
    list.size ? "names via account-env-read" : "no names (account-env-read not granted)",
    `${results.length} window requests`,
    `period total source: ${Object.entries(sources).map(([k, n]) => `${k}×${n}`).join(", ")}`,
  ];
  if (notes.length) parts.push(`warnings: ${notes.slice(0, 4).join(" | ")}${notes.length > 4 ? ` (+${notes.length - 4})` : ""}`);
  return { environments, diag: parts.join("; ") };
}
