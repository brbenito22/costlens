# CostLens — tenant billing export (optional workflow)

> **Do you need this?** Only if you want **host-level cost detail from several tenants in one
> place**. CostLens already shows the official cost of every tenant. If one tenant's own detail is
> enough, just install CostLens in that tenant and skip this page.

## What it does — in one sentence

Every day, in each tenant where you import it, the workflow reads yesterday's billing usage
(cost drivers by **capability** and **host**) and sends that summary to **one central tenant**,
where you can query all tenants together.

```
 Tenant A ─┐
 Tenant B ─┼──  once a day: billing summary  ──►  CENTRAL tenant  ──►  one notebook / dashboard
 Tenant C ─┘     (capability × host, ~0 GB read)    (bizevents)          with every tenant's hosts
```

---

## Before you start — fill in this table

You will need exactly **two values**. Write them down first:

| # | Value | Where you get it | Example format |
|---|---|---|---|
| ① | **Central tenant URL** | The tenant that will *receive* the data. Use the **classic** URL (`.live.dynatrace.com`), not `.apps.` | `https://abc12345.live.dynatrace.com` |
| ② | **Credential id** | Created in step 2 below | `CREDENTIALS_VAULT-0123456789ABCDEF` |

Time needed: about **10 minutes** for the central tenant + **5 minutes per source tenant**.

---

## Part A — Central tenant (do this ONCE)

**Step 1 — Create the token that allows receiving data**

1. Open the **central** tenant.
2. Go to **Access tokens** (search "Access tokens" in the top search).
3. Click **Generate new token**.
4. Name: `costlens-export-ingest`.
5. Scope: search and select **only** `bizevents.ingest` ("Ingest bizevents").
6. Click **Generate token** and **copy the token** (it is shown only once).

✅ You now have value ① (the central URL) and a token for step 2.

---

## Part B — Each source tenant (repeat for every tenant you want to see)

**Step 2 — Store the token safely (Credential Vault)**

1. Open the **source** tenant.
2. Go to **Credential Vault** (search "Credential Vault").
3. Click **Add credential**.
4. Type: **Token**. Name: `costlens-central-ingest`. Paste the token from step 1.
5. Make sure the credential is **usable by workflows / AppEngine** (in recent versions this is the
   credential scope option for *AppEngine* or *Workflows*; enable it).
6. Save, then open the credential and **copy its id** (`CREDENTIALS_VAULT-…`).

✅ This is value ②.

**Step 3 — Allow the tenant to call the central tenant**

1. Go to **Settings → General → Environment management → External requests**
   (or search "External requests").
2. Click **Add** and type the central host **without** `https://`, for example
   `abc12345.live.dynatrace.com`.
3. Save.

**Step 4 — Import the workflow**

1. Download [`costlens-tenant-export.yaml`](costlens-tenant-export.yaml) from this repository.
2. Open the **Workflows** app → **Upload** (top right) → choose the file.
3. The workflow **"CostLens — tenant billing export"** opens with two tasks.

**Step 5 — Fill in the two values**

1. Click the task **`send_to_central`**.
2. At the very top of the script, replace the two placeholders:

   ```js
   const CENTRAL_URL = '<YOUR_CENTRAL_TENANT_URL>';      // ← value ①
   const CREDENTIAL_ID = '<YOUR_CREDENTIAL_VAULT_ID>';   // ← value ②
   ```

   Example after editing:

   ```js
   const CENTRAL_URL = 'https://abc12345.live.dynatrace.com';
   const CREDENTIAL_ID = 'CREDENTIALS_VAULT-0123456789ABCDEF';
   ```

3. Click **Save** (top right).

**Step 6 — Test it now**

1. Click **Run** (top right).
2. Wait until both tasks are green.
3. Open the result of **`send_to_central`**. You should see something like:

   ```json
   { "day": "2026-12-01", "source": "xyz98765", "rows": 42, "sent": 42 }
   ```

✅ Done. From now on it runs **automatically every day at 03:15 UTC** (change it in the trigger if
you prefer another time).

---

## Part C — See the data (central tenant)

Open a **Notebook** in the central tenant and paste:

**Did every tenant send yesterday's data?**

```dql
fetch bizevents, from: now()-7d
| filter event.type == "costlens.billing.daily"
| summarize rows = count(), by: { tenant = costlens.source.environment, day = costlens.day }
| sort day desc
```

**Hosts driving cost, all tenants together**

```dql
fetch bizevents, from: now()-30d
| filter event.type == "costlens.billing.daily" and isNotNull(host.name)
| summarize gib_hours = sum(gib_hours), host_hours = sum(host_hours),
            by: { tenant = costlens.source.environment, host.name, capability }
| sort gib_hours desc
| limit 100
```

**Usage per capability per tenant**

```dql
fetch bizevents, from: now()-30d
| filter event.type == "costlens.billing.daily"
| summarize gib_hours = sum(gib_hours), data_gib = sum(data_gib), sessions = sum(sessions),
            by: { tenant = costlens.source.environment, capability }
| sort tenant asc, gib_hours desc
```

The data contains **quantities, not money**. Multiply by your rate card (the same prices CostLens
uses) to turn them into cost.

---

## Troubleshooting

| What you see | Cause | Fix |
|---|---|---|
| `Fill in CENTRAL_URL…` / `Fill in CREDENTIAL_ID…` | Placeholders still in the script | Step 5 |
| `Credential has no token` | Wrong credential type | Recreate it as type **Token** (step 2) |
| Error reading the credential (403 / not found) | Credential not usable by workflows, or wrong id | step 2, item 5 and check the id |
| `fetch failed` / host not allowed | Central host not in External requests | Step 3 (host only, no `https://`) |
| `Central ingest failed: HTTP 401/403` | Token invalid or missing scope | New token with `bizevents.ingest` (step 1) |
| `send_to_central` is **skipped** | No billing usage yesterday in that tenant | Normal for an idle tenant |
| No data in Part C | Wrong central URL (`.apps.` instead of `.live.`) or the run failed | Check step 5 and the run log |

---

## What exactly is sent

One business event per **day × capability × host** (usage without a host — Logs, Synthetic,
AppEngine… — is sent with `host.id = null`):

| Field | Meaning |
|---|---|
| `event.type` | always `costlens.billing.daily` |
| `costlens.day` | the summarized day (UTC, yesterday) |
| `costlens.source.environment`, `costlens.source.url` | the tenant that sent it |
| `capability` | billing capability, e.g. *Full-Stack Monitoring* |
| `host.id`, `host.name` | host the usage belongs to, when applicable |
| `gib_hours`, `host_hours`, `pod_hours` | host / Kubernetes billed quantities |
| `data_gib`, `data_gib_avg` | ingested volume; use `data_gib_avg` for *Retain* capabilities |
| `data_points`, `sessions`, `synthetic_actions`, `billing_events` | other billed quantities |

## Cost and safety

- **Reading** costs ~nothing: the query uses billing usage events (`dt.system.events`), ~0 GB scanned.
- **Receiving** in the central tenant is billed as business-event ingest; the volume is small
  (one event per capability × host per day per tenant).
- The token never appears in the script — it is read from the Credential Vault at run time.
- No personal data: only capability names, host ids/names and billed quantities.

## Documentation

- Workflows: https://docs.dynatrace.com/docs/analyze-explore-automate/workflows
- Business events ingest API: https://docs.dynatrace.com/docs/dynatrace-api/environment-api/business-analytics-v2/post-an-event
- Credential Vault: https://docs.dynatrace.com/docs/manage/credential-vault
- Access tokens: https://docs.dynatrace.com/docs/manage/identity-access-management/access-tokens-and-oauth-clients/access-tokens

> Menu names and the Credential Vault access option can vary slightly between Dynatrace versions —
> confirm them in the docs above before rolling out to a customer.
