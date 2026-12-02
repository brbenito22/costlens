import type { EnvironmentCost, EnvironmentCapabilityCost } from "../ui/app/constants/rateCard";

/**
 * Official cost PER ENVIRONMENT (tenant) of the account.
 *
 * Source: GET /sub/v3/accounts/{account}/subscriptions/{sub}/environments/cost
 * (scope account-uac-read — the same one the app already requires).
 * Response: data[] { environmentId, cost[] { startTime, endTime, value,
 * currencyCode, capabilityKey, capabilityName } }, paginated by nextPageKey.
 * https://docs.dynatrace.com/docs/dynatrace-api/account-management-api/dynatrace-platform-subscription-api/cost/get-cost-environment
 *
 * Friendly names come from GET /env/v3/accounts/{account}/environments, which
 * needs the OPTIONAL scope account-env-read. Without it the environment id is
 * shown instead — nothing else breaks.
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

const DAY = 86_400_000;
const MAX_PAGES = 50;

/** Accumulates rows into env → capability → day buckets. */
function addRows(
  acc: Map<string, Map<string, { key: string; name: string; byDay: Map<string, number> }>>,
  environmentId: string,
  rows: CostRow[],
) {
  const caps = acc.get(environmentId) ?? new Map();
  for (const r of rows) {
    const v = Number(r.value);
    if (!isFinite(v)) continue;
    const key = String(r.capabilityKey ?? r.capabilityName ?? "unknown");
    const name = String(r.capabilityName ?? r.capabilityKey ?? "Unknown");
    const day = String(r.startTime ?? r.endTime ?? "").slice(0, 10);
    if (!day) continue;
    const cap = caps.get(key) ?? { key, name, byDay: new Map<string, number>() };
    cap.byDay.set(day, (cap.byDay.get(day) ?? 0) + v);
    caps.set(key, cap);
  }
  acc.set(environmentId, caps);
}

/** Turns the day buckets into period / last-30 / previous-30 totals per capability. */
function summarize(
  caps: Map<string, { key: string; name: string; byDay: Map<string, number> }>,
  periodFromMs: number,
): EnvironmentCapabilityCost[] {
  const now = Date.now();
  const d30 = now - 30 * DAY;
  const d60 = now - 60 * DAY;
  const out: EnvironmentCapabilityCost[] = [];
  for (const c of caps.values()) {
    let periodTotal = 0, last30 = 0, prev30 = 0;
    const daily = [...c.byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    for (const [day, value] of daily) {
      const ts = Date.parse(`${day}T00:00:00Z`);
      if (ts >= periodFromMs) periodTotal += value;
      if (ts >= d30) last30 += value;
      else if (ts >= d60) prev30 += value;
    }
    out.push({
      key: c.key,
      name: c.name,
      periodTotal,
      last30,
      prev30,
      daily: daily.filter(([day]) => Date.parse(`${day}T00:00:00Z`) >= d60).map(([day, value]) => ({ day, value })),
    });
  }
  return out.sort((a, b) => b.periodTotal - a.periodTotal);
}

/** Optional friendly names (account-env-read). Returns an empty map when not permitted. */
async function fetchNames(getJson: GetJson, apiBase: string, accountId: string, token: string): Promise<Map<string, { name: string; url?: string }>> {
  const names = new Map<string, { name: string; url?: string }>();
  try {
    let page: string | undefined;
    for (let i = 0; i < 10; i++) {
      const url = `${apiBase}/env/v3/accounts/${accountId}/environments?page-size=500${page ? `&page=${encodeURIComponent(page)}` : ""}`;
      const res = (await getJson(url, token)) as { records?: Array<{ environmentUuid?: string; friendlyName?: string; urlAlias?: string; url?: string }>; nextPageKey?: string };
      for (const r of res.records ?? []) {
        if (r.environmentUuid) names.set(r.environmentUuid, { name: r.friendlyName || r.urlAlias || r.environmentUuid, url: r.url });
      }
      page = res.nextPageKey;
      if (!page) break;
    }
  } catch {
    /* scope not granted — ids are shown instead */
  }
  return names;
}

/** "HTTP 400: …" first — the URL in getJson's message pushed the status out of view. */
export function shortError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = /HTTP (\d{3})\s*:?\s*([\s\S]*)$/.exec(msg);
  return (m ? `HTTP ${m[1]}: ${m[2]}` : msg).replace(/\s+/g, " ").slice(0, 220);
}

const PAGE_SIZE = 500;

type Page = { data?: Array<{ environmentId?: string; cost?: CostRow[] }>; nextPageKey?: string };

/**
 * Pages through /environments/cost for one window into the accumulator.
 * Large pages keep the number of requests low. The page-key request is tried
 * in three documented-compatible shapes (key alone, key + page-size, key +
 * the original window), because some accounts reject the bare key. If a later
 * page still fails, the tenants already received are KEPT and the error is
 * returned for the diagnostics — a partial list beats no selector at all.
 */
async function pullCosts(
  getJson: GetJson,
  base: string,
  startTime: string,
  endTime: string,
  token: string,
  acc: Map<string, Map<string, { key: string; name: string; byDay: Map<string, number> }>>,
): Promise<string | null> {
  const window = `startTime=${encodeURIComponent(startTime)}&endTime=${encodeURIComponent(endTime)}`;
  const add = (res: Page) => {
    for (const env of res.data ?? []) if (env.environmentId) addRows(acc, env.environmentId, env.cost ?? []);
    return res.nextPageKey ?? undefined;
  };
  // First page: throws on failure (the caller then tries a shorter window).
  // Large first page; if page-size is not accepted, retry with the API default.
  let first: Page;
  try {
    first = (await getJson(`${base}?${window}&page-size=${PAGE_SIZE}`, token)) as Page;
  } catch {
    first = (await getJson(`${base}?${window}`, token)) as Page;
  }
  let pageKey = add(first);
  for (let i = 1; i < MAX_PAGES && pageKey; i++) {
    const k = encodeURIComponent(pageKey);
    const variants = [`${base}?page-key=${k}`, `${base}?page-key=${k}&page-size=${PAGE_SIZE}`, `${base}?${window}&page-key=${k}`];
    let next: string | undefined;
    let lastErr: unknown = null;
    let ok = false;
    for (const url of variants) {
      try {
        next = add((await getJson(url, token)) as Page);
        ok = true;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!ok) return `page ${i + 1} failed (${shortError(lastErr)}); kept ${acc.size} tenant(s) from earlier pages`;
    pageKey = next;
  }
  return null;
}

export async function fetchEnvironmentCosts(
  getJson: GetJson,
  apiBase: string,
  accountId: string,
  subId: string,
  token: string,
  periodFrom: string | undefined,
): Promise<{ environments: EnvironmentCost[]; diag: string }> {
  const now = Date.now();
  const periodFromMs = periodFrom ? Date.parse(`${periodFrom.slice(0, 10)}T00:00:00Z`) : now - 30 * DAY;
  // Cover the billing period AND the 60 days the comparisons need.
  const startMs = Math.min(isFinite(periodFromMs) ? periodFromMs : now - 30 * DAY, now - 60 * DAY);
  const startTime = new Date(Math.floor(startMs / DAY) * DAY).toISOString().replace(/\.\d{3}Z$/, "Z");
  const endTime = new Date(now).toISOString().replace(/\.\d{3}Z$/, "Z");

  const acc = new Map<string, Map<string, { key: string; name: string; byDay: Map<string, number> }>>();
  const errors: string[] = [];
  const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
  // Full window first; if the API rejects it, fall back to the last 60 days
  // (enough for the comparisons) so the selector still works.
  const windows = [startTime, iso(Math.floor((now - 60 * DAY) / DAY) * DAY)].filter((v, i, arr) => arr.indexOf(v) === i);
  let fetched = false;
  for (const from of windows) {
    try {
      const warn = await pullCosts(getJson, `${apiBase}/sub/v3/accounts/${accountId}/subscriptions/${subId}/environments/cost`, from, endTime, token, acc);
      if (warn) errors.push(`${from.slice(0, 10)}: ${warn}`);
      fetched = true;
      break;
    } catch (e) {
      errors.push(`${from.slice(0, 10)}: ${shortError(e)}`);
      acc.clear();
    }
  }

  // Tenants of the account (optional scope): also lists tenants with no cost in the window.
  const names = await fetchNames(getJson, apiBase, accountId, token);
  for (const id of names.keys()) if (!acc.has(id)) acc.set(id, new Map());
  if (!fetched && acc.size === 0) {
    return { environments: [], diag: `environment cost failed — ${errors.join(" | ")}` };
  }

  const environments: EnvironmentCost[] = [...acc.entries()].map(([environmentId, caps]) => {
    const capabilities = summarize(caps, isFinite(periodFromMs) ? periodFromMs : now - 30 * DAY);
    return {
      environmentId,
      name: names.get(environmentId)?.name,
      url: names.get(environmentId)?.url,
      total: capabilities.reduce((s, c) => s + c.periodTotal, 0),
      capabilities,
    };
  });
  environments.sort((a, b) => b.total - a.total);
  const parts = [`${environments.length} tenant(s)`, names.size ? "names via account-env-read" : "no names (account-env-read not granted)"];
  if (!fetched) parts.push(`cost unavailable: ${errors.join(" | ")}`);
  else if (errors.length) parts.push(`warnings: ${errors.join(" | ")}`);
  return { environments, diag: parts.join("; ") };
}
