# CostLens — tenant billing export (optional workflow)

CostLens shows **official cost per tenant** for the whole account (Account Management API).
What it cannot show for *other* tenants is the **detail** — cost per host, per capability per
host, ingestion per source — because that lives in each tenant's own Grail, and an app in tenant A
cannot query tenant B.

This workflow is an **optional complement**: it runs in each tenant you want in detail, summarizes
that tenant's billing usage events once a day, and sends the summary to **one central tenant** as
business events. In the central tenant you query everything in one place.

```
 Tenant A ─┐  daily: billing usage events            ┌─> notebook / dashboard
 Tenant B ─┼─> summarized by capability + host ──────┤   (all tenants, host-level)
 Tenant C ─┘  sent as bizevents (costlens.billing.daily) └─> central tenant
```

**You do not need this to use CostLens.** Option 1 — install CostLens in each tenant — is simpler
and free; use this workflow only if you want one central, detailed view.

---

## What it sends

One bizevent per **day × capability × host** (rows without a host — e.g. Logs, Synthetic,
AppEngine — are sent with `host.id = null`):

| Field | Meaning |
|---|---|
| `event.type` | `costlens.billing.daily` |
| `costlens.day` | the summarized day (UTC, yesterday) |
| `costlens.source.environment` / `costlens.source.url` | the tenant that sent it |
| `capability` | billing capability (e.g. *Full-Stack Monitoring*) |
| `host.id`, `host.name` | host the usage belongs to (when applicable) |
| `gib_hours`, `host_hours`, `pod_hours` | host / Kubernetes billed quantities |
| `data_gib`, `data_gib_avg` | ingested / retained volume (use `data_gib_avg` for *Retain* capabilities) |
| `data_points`, `sessions`, `synthetic_actions`, `billing_events` | other billed quantities |

Quantities only — no prices. Multiply by your rate card in the central tenant (or let CostLens do
it in a future central view).

The DQL reads `dt.system.events` (billing usage events) and scans **~0 GB** — validated before
publishing.

---

## Setup

### In the CENTRAL tenant (receives the data)

1. Create an **API token** with the scope **`bizevents.ingest`** (Access tokens → Generate new token).
2. Note the tenant's classic API base URL, e.g. `https://<your-central-tenant>.live.dynatrace.com`.

### In EACH source tenant (sends the data)

1. **Credential Vault** → *Add credential* → type **Token** → paste the central token.
   Make sure the credential can be used by workflows (credential scope / "allow access for
   AppEngine and Workflows" — the exact option name varies by version; check the Credential Vault
   page). Copy its id (`CREDENTIALS_VAULT-…`).
2. **Allow the outbound call:** Settings → General → Environment management → **External requests**
   → add the central tenant host (e.g. `<your-central-tenant>.live.dynatrace.com`, no `https://`).
3. **Import the workflow:** Workflows app → **Upload** → `costlens-tenant-export.yaml`.
4. Open the task **`send_to_central`** and fill in the two placeholders at the top of the script:

   ```js
   const CENTRAL_URL = '<YOUR_CENTRAL_TENANT_URL>';
   const CREDENTIAL_ID = '<YOUR_CREDENTIAL_VAULT_ID>';
   ```

5. **Run it once manually** and check the result of `send_to_central`
   (`{ day, source, rows, sent }`). The schedule then runs daily at 03:15 UTC.

The workflow needs the usual Workflows permissions to run DQL on `dt.system.events`
(`storage:system:read`) and to read the credential.

---

## Validate in the central tenant

```dql
fetch bizevents, from: now()-7d
| filter event.type == "costlens.billing.daily"
| summarize rows = count(), by: { costlens.source.environment, costlens.day }
| sort costlens.day desc
```

Host-level view across tenants:

```dql
fetch bizevents, from: now()-30d
| filter event.type == "costlens.billing.daily" and isNotNull(host.name)
| summarize gib_hours = sum(gib_hours), host_hours = sum(host_hours),
            by: { costlens.source.environment, host.name, capability }
| sort gib_hours desc
| limit 100
```

---

## Cost and safety notes

- **Reading** is ~free (billing usage events). **Ingesting** bizevents in the central tenant is
  billed like any business event — the volume is small (one event per capability × host per day).
- The token stays in the Credential Vault; the script never contains it.
- Nothing personal is sent — only capability names, host ids/names and billed quantities.

## Documentation

- Workflows — upload / import templates: https://docs.dynatrace.com/docs/analyze-explore-automate/workflows
- Business events ingest API: https://docs.dynatrace.com/docs/dynatrace-api/environment-api/business-analytics-v2/post-an-event
- Credential Vault: https://docs.dynatrace.com/docs/manage/credential-vault
- External requests (allowlist for AppEngine / Workflows): https://docs.dynatrace.com/docs/platform/appengine/app-functions

> Validate the Credential Vault access option and the exact doc paths for your Dynatrace version
> before rolling out to a customer.
