import { appSettingsObjectsClient } from "@dynatrace-sdk/client-app-settings-v2";
import { defaultRateCard } from "../ui/app/constants/rateCard";
import { fetchEnvironmentCosts, retryDelay, setDeadline, timeLeft, RUN_BUDGET_MS } from "./environmentCosts";
import type {
  RateCardFunctionResponse,
  RateCardResponse,
  OfficialCost,
  OfficialBudget,
  OfficialCapabilityCost,
} from "../ui/app/constants/rateCard";

const SCHEMA_ID = "rate-card-settings";

interface RateCardSettings {
  rate_card_type?: "account" | "default";
  account_id?: string;
  client_id?: string;
  client_secret?: string;
  sso_url?: string;
  account_api_base?: string;
  subscription_id?: string;
  /** Manual annual commitment override (used when the API doesn't expose it). */
  annual_commitment?: number;
}

/** OAuth2 client-credentials flow against the Dynatrace SSO. */
async function authenticate(
  ssoUrl: string,
  clientId: string,
  clientSecret: string,
  accountId: string,
): Promise<string> {
  const body = new URLSearchParams();
  body.append("grant_type", "client_credentials");
  body.append("client_id", clientId);
  body.append("client_secret", clientSecret);
  body.append("scope", "account-uac-read");
  body.append("resource", `urn:dtaccount:${accountId}`);

  const res = await fetch(ssoUrl, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`SSO authentication failed: ${await res.text()}`);

  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error("SSO response did not contain an access_token");
  return json.access_token;
}

/**
 * GET with retry: the Account Management API rate-limits (HTTP 429), and a
 * dropped page silently lowered tenant totals. 429 / 5xx are retried with
 * backoff (honouring Retry-After) — but never past the run's time budget,
 * because a function that times out loses the whole response.
 */
async function getJson(url: string, token: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    if (timeLeft() < 2_000) throw new Error(`${url} → time budget exhausted`);
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) return res.json();
    const retryable = res.status === 429 || res.status >= 500;
    const wait = retryable ? retryDelay(attempt, Number(res.headers.get("retry-after")) || undefined) : null;
    if (wait === null) throw new Error(`${url} → HTTP ${res.status}: ${await res.text()}`);
    await new Promise((r) => setTimeout(r, wait));
  }
}

/** Account rate card (price list) from the Account Management API. */
async function fetchAccountRateCard(
  apiBase: string,
  accountId: string,
  token: string,
): Promise<RateCardResponse[]> {
  return (await getJson(`${apiBase}/sub/v1/accounts/${accountId}/rate-cards`, token)) as RateCardResponse[];
}

/** Recursively pulls the first numeric `value`/`cost`/`amount` from a record. */
function pickNumber(obj: unknown, keys: string[]): number | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const rec = obj as Record<string, unknown>;
  for (const k of keys) {
    if (typeof rec[k] === "number") return rec[k] as number;
    if (typeof rec[k] === "string" && rec[k] !== "" && isFinite(Number(rec[k]))) return Number(rec[k]);
  }
  return undefined;
}

/** Finds the first array of cost rows inside an unknown response shape. */
function findRows(obj: unknown): unknown[] {
  if (Array.isArray(obj)) return obj;
  if (obj && typeof obj === "object") {
    const rec = obj as Record<string, unknown>;
    for (const k of ["data", "costs", "items", "records", "result", "values"]) {
      if (Array.isArray(rec[k])) return rec[k] as unknown[];
    }
  }
  return [];
}

/**
 * Authoritative cost from the Platform Subscription API (v2).
 * Auto-discovers the subscription when one isn't configured, then sums the
 * subscription cost (Dynatrace's own computed cost). Tolerant of response-shape
 * differences; returns a diagnostic string explaining the outcome so the UI can
 * surface why the official cost is or isn't available (never exposes secrets).
 */
/**
 * Extracts the annual commitment (budget) + subscription period from a
 * subscription record, tolerating field-name differences across API versions.
 * The record may nest the budget (e.g. under `budget` or `currentPeriod`), so
 * one level of nested objects is scanned too.
 */
function extractBudget(sub: Record<string, unknown> | undefined): OfficialBudget | undefined {
  if (!sub) return undefined;
  const commitmentKeys = [
    "annualCommitment", "totalCommitment", "commitment", "budget", "totalBudget",
    "commitmentAmount", "budgetAmount",
  ];
  const startKeys = ["startTime", "startDate", "periodStart", "start", "validFrom"];
  const endKeys   = ["endTime", "endDate", "periodEnd", "end", "validTo", "expiresAt"];

  const scan = (rec: Record<string, unknown>): number | undefined => pickNumber(rec, commitmentKeys);
  const pickDate = (rec: Record<string, unknown>, keys: string[]): string | undefined => {
    for (const k of keys) {
      const v = rec[k];
      if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    }
    return undefined;
  };

  let commitment = scan(sub);
  let periodStart = pickDate(sub, startKeys);
  let periodEnd = pickDate(sub, endKeys);
  if (commitment === undefined || !periodStart) {
    for (const v of Object.values(sub)) {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        const rec = v as Record<string, unknown>;
        commitment  = commitment  ?? scan(rec);
        periodStart = periodStart ?? pickDate(rec, startKeys);
        periodEnd   = periodEnd   ?? pickDate(rec, endKeys);
      }
    }
  }
  if (commitment === undefined || commitment <= 0) return undefined;
  return { commitment, periodStart, periodEnd, source: "api" };
}

/**
 * Per-capability OFFICIAL costs from the raw cost rows — the same data that
 * populates Account Management's capability table. Detects the capability
 * name field defensively; when rows are time-sliced (≥5 rows per capability)
 * it also derives trailing-30d and previous-30d totals for AM-style deltas.
 * Returns [] when rows carry no capability dimension (UI then falls back to
 * the Grail×rate-card estimation — no regression).
 */
function extractCapabilityCosts(rows: Array<Record<string, unknown>>): OfficialCapabilityCost[] {
  const nameKeys = ["capabilityKey", "capabilityName", "capability", "name", "displayName", "key", "product"];
  const valueKeys = ["value", "cost", "totalCost", "amount", "total"];
  const timeKeys = ["endTime", "endDate", "end", "startTime", "startDate", "start", "date", "day"];

  const nameKey = nameKeys.find((k) => rows.some((r) => typeof r[k] === "string" && (r[k] as string).length > 0));
  if (!nameKey) return [];

  const now = Date.now();
  const d30 = now - 30 * 86_400_000;
  const d60 = now - 60 * 86_400_000;
  const agg = new Map<string, { periodTotal: number; last30: number; prev30: number; rows: number; timed: number }>();

  for (const r of rows) {
    const name = r[nameKey];
    if (typeof name !== "string" || !name) continue;
    const v = pickNumber(r, valueKeys);
    if (v === undefined) continue;
    let ts = NaN;
    for (const k of timeKeys) {
      if (typeof r[k] === "string" && r[k]) { ts = Date.parse(r[k] as string); break; }
    }
    const a = agg.get(name) ?? { periodTotal: 0, last30: 0, prev30: 0, rows: 0, timed: 0 };
    a.periodTotal += v;
    a.rows++;
    if (isFinite(ts)) {
      a.timed++;
      if (ts >= d30) a.last30 += v;
      else if (ts >= d60) a.prev30 += v;
    }
    agg.set(name, a);
  }

  return [...agg.entries()]
    .map(([name, a]) => ({
      name,
      periodTotal: a.periodTotal,
      // Time-derived windows only when the capability is genuinely time-sliced;
      // a single period-total row would masquerade as "last 30d" otherwise.
      last30: a.rows >= 5 && a.timed === a.rows ? a.last30 : null,
      prev30: a.rows >= 5 && a.timed === a.rows ? a.prev30 : null,
    }))
    .sort((x, y) => y.periodTotal - x.periodTotal);
}

/**
 * OFFICIAL per-capability costs via the documented `capabilityKeys` filter of
 * GET /cost — the response is time-bucketed (daily rows: startTime/endTime/
 * value) but carries NO capability field, so one request per capability is the
 * only way to attribute it. Requests run in chunks of 3 to stay polite with
 * the Account Management API; a failed key simply yields no row (fallback to
 * the Grail estimation for that capability — no regression).
 */
async function fetchPerCapabilityCosts(
  apiBase: string,
  accountId: string,
  subId: string,
  token: string,
  capabilities: Array<{ key: string; name: string }>,
  period: { start?: string; end?: string } = {},
): Promise<OfficialCapabilityCost[]> {
  const valueKeys = ["value", "cost", "totalCost", "amount", "total"];
  const now = Date.now();
  const d30 = now - 30 * 86_400_000;
  const d60 = now - 60 * 86_400_000;
  const out: OfficialCapabilityCost[] = [];

  const fetchOne = async (c: { key: string; name: string }): Promise<OfficialCapabilityCost | undefined> => {
    try {
      const res = await getJson(
        `${apiBase}/sub/v2/accounts/${accountId}/subscriptions/${subId}/cost?capabilityKeys=${encodeURIComponent(c.key)}`,
        token,
      );
      const all = findRows(res) as Array<Record<string, unknown>>;
      const rows = inPeriod(all, period.start, period.end);
      let periodTotal = 0, last30 = 0, prev30 = 0, timed = 0, counted = 0;
      // last30 / prev30 may reach back before the period start, so use all rows for them.
      for (const r of all) {
        const v = pickNumber(r, valueKeys);
        const tsRaw = (r.endTime ?? r.startTime) as string | undefined;
        const ts = typeof tsRaw === "string" ? Date.parse(tsRaw) : NaN;
        if (v === undefined || !isFinite(ts)) continue;
        if (ts >= d30) last30 += v;
        else if (ts >= d60) prev30 += v;
      }
      for (const r of rows) {
        const v = pickNumber(r, valueKeys);
        if (v === undefined) continue;
        counted++;
        periodTotal += v;
        const tsRaw = (r.endTime ?? r.startTime) as string | undefined;
        if (typeof tsRaw === "string" && isFinite(Date.parse(tsRaw))) timed++;
      }
      // A capability billed at ZERO is a real answer (included volume, not used):
      // keep it, so the UI never falls back to a Grail estimate for it.
      if (counted === 0) return { name: c.name, periodTotal: 0, last30: 0, prev30: 0 };
      const sliced = counted >= 5 && timed === counted;
      return { name: c.name, periodTotal, last30: sliced ? last30 : null, prev30: sliced ? prev30 : null };
    } catch {
      return undefined;
    }
  };

  for (let i = 0; i < capabilities.length; i += 3) {
    const chunk = capabilities.slice(i, i + 3);
    const results = await Promise.all(chunk.map(fetchOne));
    for (const r of results) if (r) out.push(r);
  }
  return out.sort((a, b) => b.periodTotal - a.periodTotal);
}

/**
 * Resolves which subscription to bill against, and reads its annual
 * commitment. The list call happens even when an id is configured: the record
 * itself carries the commitment + subscription period, which the id alone
 * cannot give us.
 */
/** "2026-02-10" from a date-ish string, or undefined. */
const dayOf = (v: unknown): string | undefined =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined;

/**
 * The subscription that is billing TODAY. Accounts keep old (expired)
 * subscriptions in the list, and taking the first one showed a finished
 * period with zero recent cost. Preference: explicitly configured id →
 * status ACTIVE → period covering today → most recent start.
 */
function pickSubscription(list: Array<Record<string, unknown>>, configured: string | undefined): Record<string, unknown> | undefined {
  const idOf = (r: Record<string, unknown>) => (r.subscriptionUuid ?? r.uuid ?? r.id) as string | undefined;
  if (configured) {
    const hit = list.find((r) => idOf(r) === configured);
    if (hit) return hit;
  }
  const today = new Date().toISOString().slice(0, 10);
  const start = (r: Record<string, unknown>) => dayOf(r.startTime) ?? "";
  const covers = (r: Record<string, unknown>) => start(r) <= today && (dayOf(r.endTime) ?? "9999-12-31") >= today;
  const active = (r: Record<string, unknown>) => String(r.status ?? "").toUpperCase() === "ACTIVE";
  const byRecent = (x: Record<string, unknown>[]) => [...x].sort((m, n) => start(n).localeCompare(start(m)));
  return (
    byRecent(list.filter((r) => active(r) && covers(r)))[0] ??
    byRecent(list.filter(covers))[0] ??
    byRecent(list.filter(active))[0] ??
    byRecent(list)[0]
  );
}

async function resolveSubscription(
  apiBase: string,
  accountId: string,
  token: string,
  subscriptionId: string | undefined,
): Promise<{ subId?: string; budget?: OfficialBudget; diag?: string; periodStart?: string; periodEnd?: string }> {
  const subs = await getJson(`${apiBase}/sub/v2/accounts/${accountId}/subscriptions`, token);
  const list = findRows(subs) as Array<Record<string, unknown>>;
  const chosen = pickSubscription(list, subscriptionId);
  const budget = extractBudget(chosen);
  const subId = (chosen?.subscriptionUuid ?? chosen?.uuid ?? chosen?.id) as string | undefined;

  if (!subId) {
    const keys = subs && typeof subs === "object" ? Object.keys(subs as object).join(",") : typeof subs;
    return { budget, diag: `no subscription found (subscriptions response: ${list.length} rows; top-level: ${keys})` };
  }
  // Documented on GET subscriptions: startTime / endTime ("2021-05-01").
  const periodStart = budget?.periodStart ?? dayOf(chosen?.startTime);
  const periodEnd = budget?.periodEnd ?? dayOf(chosen?.endTime);
  const diag = `subscription ${String(chosen?.name ?? subId)} (${String(chosen?.status ?? "?")}, ${periodStart ?? "?"} → ${periodEnd ?? "?"}) of ${list.length}`;
  return { subId, budget, periodStart, periodEnd, diag };
}

/** Keeps only cost rows that fall inside the subscription period (the cost API has no period filter). */
function inPeriod(rows: Array<Record<string, unknown>>, start?: string, end?: string): Array<Record<string, unknown>> {
  if (!start) return rows;
  const from = Date.parse(`${start}T00:00:00Z`);
  const to = end ? Date.parse(`${end}T23:59:59Z`) : Number.POSITIVE_INFINITY;
  return rows.filter((r) => {
    const raw = (r.startTime ?? r.endTime ?? r.lastBookingDate) as string | undefined;
    const ts = typeof raw === "string" ? Date.parse(raw) : NaN;
    return !isFinite(ts) || (ts >= from && ts <= to);
  });
}

/** First string value among `keys` present on the row, or undefined. */
function pickDate(row: Record<string, unknown>, keys: string[]): string | undefined {
  for (const k of keys) {
    if (typeof row[k] === "string" && row[k]) return row[k] as string;
  }
  return undefined;
}

/**
 * Sums the cost rows and derives the billing window and currency.
 *
 * Field names vary across API revisions, so each value is looked up through a
 * candidate list rather than a fixed key. `matched` reports how many rows
 * actually yielded a number — zero means the shape changed and the caller
 * should surface a diagnostic instead of a confident zero.
 */
function aggregateCostRows(rows: Array<Record<string, unknown>>): {
  total: number;
  matched: number;
  currency: string;
  periodFrom?: string;
  periodTo?: string;
} {
  const valueKeys = ["value", "cost", "totalCost", "amount", "total"];
  // Cost rows carry the billing window as startTime/endTime (per Cost API v2).
  const startKeys = ["startTime", "startDate", "start", "from", "periodStart", "date", "day", "billingDate"];
  const endKeys = ["endTime", "endDate", "end", "to", "periodEnd"];

  let total = 0;
  let matched = 0;
  const starts: string[] = [];
  const ends: string[] = [];

  for (const r of rows) {
    const v = pickNumber(r, valueKeys);
    if (v !== undefined) { total += v; matched++; }
    const s = pickDate(r, startKeys);
    if (s) starts.push(s);
    const e = pickDate(r, endKeys);
    if (e) ends.push(e);
  }

  const currency =
    (rows.find((r) => r.currencyCode || r.currency)?.currencyCode as string | undefined) ??
    (rows.find((r) => r.currency)?.currency as string | undefined) ??
    "USD";

  starts.sort();
  ends.sort();
  return {
    total,
    matched,
    currency,
    periodFrom: starts[0]?.slice(0, 10),
    periodTo: (ends[ends.length - 1] ?? starts[starts.length - 1])?.slice(0, 10),
  };
}

async function fetchOfficialCost(
  apiBase: string,
  accountId: string,
  token: string,
  subscriptionId: string | undefined,
): Promise<{ cost?: OfficialCost; budget?: OfficialBudget; capabilityCosts?: OfficialCapabilityCost[]; diag: string; subId?: string; periodStart?: string }> {
  let budget: OfficialBudget | undefined;
  let subId: string | undefined;
  let periodStart: string | undefined;
  try {
    const sub = await resolveSubscription(apiBase, accountId, token, subscriptionId);
    budget = sub.budget;
    subId = sub.subId;
    periodStart = sub.periodStart;
    if (!sub.subId) return { budget, diag: sub.diag ?? "no subscription found" };

    const cost = await getJson(`${apiBase}/sub/v2/accounts/${accountId}/subscriptions/${sub.subId}/cost`, token);
    const rows = inPeriod(findRows(cost) as Array<Record<string, unknown>>, sub.periodStart, sub.periodEnd);
    if (rows.length === 0) {
      const keys = cost && typeof cost === "object" ? Object.keys(cost as object).join(",") : typeof cost;
      return { budget, subId, periodStart, diag: `cost endpoint returned no rows (top-level keys: ${keys})` };
    }

    const agg = aggregateCostRows(rows);
    if (agg.matched === 0) {
      return { budget, subId, periodStart, diag: `cost rows had no numeric value field (row keys: ${Object.keys(rows[0]).join(",")})` };
    }

    const capabilityCosts = extractCapabilityCosts(rows);
    const window = agg.periodFrom ? `${agg.periodFrom} → ${agg.periodTo}` : "no period";
    return {
      cost: {
        total: agg.total,
        currency: agg.currency,
        subscriptionId: sub.subId,
        // The commitment period start (what Account Management shows), not the first booked day.
        periodFrom: sub.periodStart ?? agg.periodFrom,
        periodTo: agg.periodTo,
      },
      budget,
      capabilityCosts,
      diag: `ok · ${sub.diag ?? ""} · ${agg.matched}/${rows.length} rows, ${window}, ${capabilityCosts.length} capabilities`,
    };
  } catch (e) {
    return { budget, subId, periodStart, diag: e instanceof Error ? e.message : "unknown error" };
  }
}

/**
 * App function: returns the environment rate card plus, when available, the
 * authoritative total cost from the Platform Subscription API.
 * Falls back to the Dynatrace default rate card for trial/sprint tenants or
 * when "account" mode isn't configured.
 */
export default async function (): Promise<RateCardFunctionResponse> {
  setDeadline(RUN_BUDGET_MS);
  try {
    const stored = await appSettingsObjectsClient.getEffectiveAppSettingsValues({ schemaId: SCHEMA_ID });
    const settings = stored.items?.[0]?.value as RateCardSettings | undefined;

    if (!settings || settings.rate_card_type !== "account") {
      return { data: defaultRateCard, source: "default" };
    }

    const { account_id, client_id, client_secret } = settings;
    if (!account_id) throw new Error("Account ID is missing.");
    if (!client_id) throw new Error("OAuth Client ID is missing.");
    if (!client_secret) throw new Error("OAuth Client Secret is missing.");

    const ssoUrl = settings.sso_url || "https://sso.dynatrace.com/sso/oauth2/token";
    const apiBase = settings.account_api_base || "https://api.dynatrace.com";

    const token = await authenticate(ssoUrl, client_id, client_secret, account_id);

    const accountRateCard = await fetchAccountRateCard(apiBase, account_id, token);
    const { cost: officialCost, budget, capabilityCosts, diag, subId, periodStart } = await fetchOfficialCost(
      apiBase, account_id, token, settings.subscription_id,
    );

    // The aggregate /cost rows carry no capability dimension (per API docs), so
    // when the inline extraction finds none, fan out per-capability using the
    // documented `capabilityKeys` filter with the rate card's own keys.
    let finalCapCosts = capabilityCosts ?? [];
    if (finalCapCosts.length === 0 && officialCost?.subscriptionId && accountRateCard?.length) {
      const keys = (accountRateCard[0]?.capabilities ?? [])
        .filter((c) => c.key && c.name)
        .map((c) => ({ key: String(c.key), name: String(c.name) }));
      if (keys.length > 0) {
        finalCapCosts = await fetchPerCapabilityCosts(apiBase, account_id, officialCost.subscriptionId, token, keys, {
          start: officialCost.periodFrom,
        });
      }
    }
    const officialCostDiag = `${diag}; per-capability: ${finalCapCosts.length}`;

    // Per-tenant split (same scope). Powers the tenant selector when the
    // account has more than one environment.
    // Independent of the aggregate /cost call: a failure there must not hide the tenant split.
    const envSubId = officialCost?.subscriptionId ?? subId;
    const env = envSubId
      ? await fetchEnvironmentCosts(getJson, apiBase, account_id, envSubId, token, officialCost?.periodFrom ?? periodStart)
      : { environments: [], diag: "no subscription found for the tenant split" };
    const envFields = { environmentCosts: env.environments, environmentCostsDiag: env.diag };

    // Manual commitment override wins when the API doesn't expose the budget.
    const manual = Number(settings.annual_commitment);
    const officialBudget =
      budget ??
      (isFinite(manual) && manual > 0
        ? ({ commitment: manual, source: "settings" } as OfficialBudget)
        : undefined);

    if (!accountRateCard || accountRateCard.length === 0) {
      return { data: defaultRateCard, source: "default", officialCost, officialCostDiag, officialBudget, officialCapabilityCosts: finalCapCosts, ...envFields };
    }
    return { data: accountRateCard, source: "account", officialCost, officialCostDiag, officialBudget, officialCapabilityCosts: finalCapCosts, ...envFields };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { data: defaultRateCard, source: "default", error: message };
  }
}
