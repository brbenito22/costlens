# CostLens

**See where your Dynatrace spend goes.** CostLens is a Dynatrace **AppEngine** app that turns the
platform's own metering into a cost cockpit: how much you spend, what changed, and exactly which
capabilities the money flows into — priced with your **contract rate card** and aligned with
**Account Management**.

Built with React + the Dynatrace **Strato** design system. English UI. Open source under the [MIT License](LICENSE).

![Cost Cockpit](docs/screenshots/cockpit.jpg)

---

## What it does

- **Same numbers as Account Management.** With the account rate card configured, costs are the official values of the Platform Subscription API — per tenant and for the whole account — for the billing period, the last 30 complete days ("Last 0-30 days") and the 30 before.
- **One window, dates on every number.** Every tab uses the Account Management billing period (or the last 30 days without the account rate card). There is no timeframe picker, and each tile states the days it covers (e.g. *10 Feb → today*, *Now … · 2 Nov → 1 Dec*). The *i* on each tile explains what the number is and how it is calculated.
- **Follow the money.** An animated flow (Sankey) from the total bill → business area → capability. Band width = cost; flow speed = growth.
- **Automatic signals.** Growth vs the previous 30 days, new charges, daily spikes, concentration and spend acceleration — each one clickable down to the capability.
- **Up or down, at a glance.** Week-over-week (complete days) and 30-days-over-30-days comparison per capability, with day-by-day bars.
- **Official numbers when available.** Reads the per-capability **Dynatrace Official Cost** from the Platform Subscription API and calibrates estimates against it.
- **Cheap to run.** Cost views read `dt.system.events` billing usage events (~0 GB scanned) and share one cached result across tabs; heavy raw scans only run when you open the section that needs them.

---

## Tabs

| Tab | What you see |
|-----|--------------|
| **Cost Cockpit** | Tenant spend in the billing period, last 30 days vs the previous 30, monthly forecast + 7-day pace, biggest cost driver, signals, the money-flow diagram and a searchable capability ranking |
| **Infra & Cloud** | Area spend and capabilities (Full-Stack, Infrastructure, Kubernetes, Metrics…), then on demand: hosts, Kubernetes and cloud providers (AWS / Azure / GCP) |
| **Observability & Apps** | Two areas in one tab — *Observability data* (logs, traces, events, bizevents) and *Digital experience & platform* (RUM, Synthetic, AppEngine, automations) — selected by their spend cards |
| **Billing** | Tenant cost and whole-account cost, projections, budget vs commitment, official daily cost, **what went up / what went down** (week or 30d), price × quantity table with CSV. The only tab that offers *Whole account* |
| **Cost Allocation** | Coverage, allocated vs unassigned, and cost per **cost center** / **product** from the `dt.cost.*` tags |
| **Query Cost** | Grail query spend by dashboard, user and app, query-size signals and recoverable waste from repeated queries |

---

## App tour

### Cost Cockpit — *how much, what changed, where it goes*
![Cost Cockpit](docs/screenshots/cockpit.jpg)
Five consolidated numbers for the selected tenant, each with its dates, and the signal counter. Click the counter to jump to the findings.

![Follow the money](docs/screenshots/cockpit-flow.jpg)
Total → area → capability. Hover to isolate a path, click to open the capability. Capabilities under 1% are grouped per area so the diagram stays readable.

### Infra & Cloud
![Infra & Cloud](docs/screenshots/infra-cloud.jpg)
The cockpit pattern scoped to hosts, Kubernetes and cloud. Inventories open on demand — their queries only run when the section is expanded.

![Cloud providers](docs/screenshots/cloud-providers.jpg)
AWS, Azure and GCP services as tiles (monitored ones highlighted with the provider color). Clicking a service opens its detail: entity count and cost, top hosts by cost as bars (host-backed services such as EC2 / Azure VM / GCE) or the entity list (managed services), search, and the full table on demand.

### Observability & Apps
![Observability & Apps](docs/screenshots/observability-apps.jpg)
Two areas, one tab. The area cards show spend, trend and a sparkline and act as the switch.

### Billing — *did it go up or down?*
![Billing](docs/screenshots/billing.jpg)
![What went up, what went down](docs/screenshots/billing-compare.jpg)
This week vs last week (complete days only) or last 30 days vs the previous 30: total with change badge, day-by-day bars, and one row per capability — ○ before → ● now, red when it grew, green when it fell.

### Capability detail
![Capability detail](docs/screenshots/capability-detail.jpg)
Cost with both comparisons (week and 30d), quantity and unit price, day-by-day bars, animated cost and quantity trends, and the per-interval table on demand.

### Cost Allocation and Query Cost
![Cost Allocation](docs/screenshots/cost-allocation.jpg)
![Query Cost](docs/screenshots/query-cost.jpg)

---

## How the account rate card is captured

Prices come from your **account rate card** in Account Management. The app needs only one OAuth
client with **one permission**:

| What | Value |
|------|-------|
| Permission | **Account UAC read** — `account-uac-read` (only this one) |
| Values to paste | Account ID (UUID), Client ID (`dt0s02.…`), Client Secret |

1. **myaccount.dynatrace.com** → Identity & access management → OAuth clients → *Create client* → select only `account-uac-read`.
2. Copy the **Client ID**, the **Client Secret** (shown once) and the **Account ID** (the UUID in the myaccount URL).
3. In CostLens → **Billing → Configure rate card** → *Account Rate Card* → paste the three values. Leave the other fields as they are.
4. If prices don't change, allow outbound calls to `sso.dynatrace.com` and `api.dynatrace.com` in **Settings → General → External requests**.

**Accounts with several tenants.** When the account has more than one environment, a **Tenant** selector appears at the top. It opens on the tenant the app runs in, and every value on Cockpit, Infra & Cloud, Observability & Apps, Cost Allocation and Query Cost is for the selected tenant only. *Whole account* (every tenant summed, like Account Management) is offered only on the **Billing** tab, so the account total never mixes with a tenant value. Each cost tile has an *i* that explains what the number is and how it is calculated. Optionally add `account-env-read` to the client to show tenant names instead of IDs.

How the per-tenant numbers are built (same `account-uac-read` permission):

| Number | Source |
|--------|--------|
| Tenant totals (billing period, last 30 / previous 30 days, weeks) | `GET /sub/v2/.../cost?environmentIds=<tenant>` — one call per tenant, rows per day; the same source as the whole-account total, so it matches Account Management |
| Split by capability | `GET /sub/v3/.../environments/cost` for the last 60 days, each day scaled to that day's official total (older days by the capabilities' shares) |
| Hosts, ingestion, query detail | This tenant's Grail (`dt.system.events`, entities) — available for the tenant the app runs in |

The Account Management API rate-limits (HTTP 429): calls are retried with backoff inside a fixed time budget, and **Billing → Diagnostics** shows, per tenant, where each number came from and any call that failed.

An AppEngine function exchanges the client credentials for a token, reads the rate card and the
per-capability official cost from the Account Management / Subscription APIs, and returns only
prices and totals to the UI. The secret stays in the app settings (stored encrypted) and never
reaches the browser. Without the account rate card the app uses Dynatrace public list prices (USD).

![Settings — Rate Card](docs/screenshots/settings-rate-card.jpg)

---

## Optional: detail from other tenants (workflow)

CostLens shows **official cost per tenant** for the whole account. Host-level detail (cost per host,
per capability per host) lives in each tenant's own Grail, which an app in another tenant cannot
read. Two ways to get it:

1. **Install CostLens in each tenant** — simplest, no extra cost; each tenant sees its own detail.
2. **[`workflows/costlens-tenant-export.yaml`](workflows/)** — a workflow you import in each tenant
   that, once a day, summarizes the tenant's billing usage events (~0 GB scanned) by capability and
   host and sends them as bizevents (`costlens.billing.daily`) to one central tenant. Fill in your
   own central tenant URL and Credential Vault id; setup steps and validation queries are in
   [`workflows/README.md`](workflows/README.md).

---

## Architecture

```
        ┌───────────────────────────────────────────────┐
        │              CostLens — UI                     │
        │           React + Strato · 6 tabs              │
        └───────────────┬───────────────────┬───────────┘
                        │                   │
        DQL → Grail     │                   │   App Function (OAuth client-credentials)
        (queryExecute)  ▼                   ▼   — external, authenticated
   ┌────────────────────────────┐   ┌──────────────────────────────────┐
   │ dt.system.events           │   │ Account Management API            │
   │   BILLING_USAGE_EVENT      │   │   → contract rate card (BRL)      │
   │ dt.entity.* (hosts/K8s/…)  │   │ Platform Subscription / Cost API  │
   │ logs · spans · metrics     │   │   → official cost + period        │
   └─────────────┬──────────────┘   └─────────────────┬────────────────┘
                 └──────────────┬──────────────────────┘
                                ▼
                        ┌───────────────┐
                        │  Cost Engine  │  cost = quantity × price/unit
                        └───────┬───────┘
                                ▼
                        ┌───────────────┐
                        │  Calibration  │  × (official cost ÷ estimate), per capability
                        └───────┬───────┘
                                ▼
        KPIs · per-capability · offenders · projections · allocation · query cost
```

Two data channels:

1. **In-tenant (Grail) via DQL** — `queryExecutionClient.queryExecute` from the UI. No secrets, runs as the app's permissions.
2. **External via the App Function** — `api/get-rate-card.function.ts` runs server-side on AppEngine, authenticates with an OAuth client (`account-uac-read`), and calls the Account Management + Subscription APIs. External calls **cannot** be made from the browser, and the target hosts must be allow-listed (see Setup).

---

## How each component is captured

### 1. Billing / cost (the core)

Source of truth is **`fetch dt.system.events | filter event.kind == "BILLING_USAGE_EVENT"`** — these
events *are* Dynatrace's metering (they even carry `dt.cost.product` / `dt.cost.costcenter`). The
billing query (`billingDetailByTypeQuery`) sums, per `event.type`, the metered field for that capability.

The **Cost Engine** (`ui/app/utils/costEngine.ts`) maps each capability to a *unit* and multiplies
`quantity × rate-card price/unit`:

| Unit | Metered field | Capabilities |
|------|---------------|--------------|
| `gib_hours` | `billed_gibibyte_hours` | Full-Stack, Runtime Vulnerability |
| `host_hours` | `billed_host_hours` | Infrastructure |
| `pod_hours` | `billed_pod_hours` | Kubernetes Platform Monitoring |
| `gib` | `billed_bytes` + `ingested_bytes` | Logs/Traces/Events ingest & query |
| `gib_days` | `avg(billed_bytes) × days` | **Retain** (logs/events) |
| `datapoints` | `data_points` | Metrics |
| `requests` | `billed_http_request_count` | HTTP Monitor |
| `actions` | `billed_synthetic_action_count` | Browser Monitor / Clickpath |
| `sessions` | `billed_sessions` | Real User Monitoring |
| `invocations` | `billed_invocations` | AppEngine Functions |

> **Retain gotcha:** Retain events are periodic *snapshots* of the total retained volume, and the
> snapshot frequency varies per tenant (hourly vs every 30 min). Cost is billed in gibibyte-days, so
> it is computed as `avg(retained GiB) × days-in-window` — frequency-independent. Summing the snapshots
> over-counts ~30×.

### 2. Rate card (contract prices)

`get-rate-card.function.ts` → OAuth (`account-uac-read`) → `GET /sub/v1/accounts/{id}/rate-cards`.
Returns each capability's price per unit in the contract currency. Falls back to a built-in
**default rate card** (list prices, USD) when the account isn't configured. Capability matching is
tolerant (`normalizeCapabilityName`), with name-based overrides for Retain / HTTP Monitor / Kubernetes.

### 3. Dynatrace Official Cost — and app-wide calibration

Same function → `GET /sub/v2/accounts/{id}/subscriptions/{sub}/cost`, called **once per capability**
via the `capabilityKeys` filter. This is the authoritative amount Dynatrace bills, with the period
read from `startTime` / `endTime`.

Quantity × price alone never reconciles exactly — DPS applies contract allowances by licensing type
that the raw metered quantities can't express (traces landed ≈ 13% high before this). So
`useCostCalibration` derives a per-capability factor, `official cost ÷ estimated cost`, and every
other tab multiplies its estimate by it. The result: the granular attribution stays granular, but the
totals match Account Management instead of merely approaching it.

Because the official figures cover Dynatrace's billing period, the Billing / Cost Allocation / Query
Cost tabs pin their window to that same period (`useBillingPeriod`) and hide the timeframe picker.

### 3b. Cost allocation and query attribution

Both read the *same* `BILLING_USAGE_EVENT` stream, just grouped by attributes the billing API doesn't
surface:

| Tab | Attribute used | Note |
|-----|----------------|------|
| Cost Allocation | `dt.cost.costcenter` / `dt.cost.product` | Arrays of objects — `arrayFirst(...)[key]`, with null and the literal `"unassigned"` folded together |
| Query Cost | `user.email`, `client.application_context`, `ai_generated` | One event per executed query, so `count()` is the true query count |
| Query Cost (per dashboard) | `client.source` → `/ui/dashboard/<uuid>` | The URL host prefix is **per session**, so the uuid must be parsed out and grouped on — grouping by raw URL splits one offender into many |

### 4. Entities (hosts, Kubernetes, cloud)

`fetch dt.entity.host`, `dt.entity.kubernetes_node`, `dt.entity.cloud_application` (workloads),
`dt.entity.cloud_application_instance` (pods). Relationships: pod→workload via `instance_of`,
host→provider via the host's `cloudType` field, K8s node identified by name join.

### 5. Consumption (Observability / Overview)

`fetch logs / spans / bizevents` (counts) and `timeseries` over `builtin:billing.*` (volumes / rates).
Span counts come from `dt.system.events ingested_spans` (≈0 GB scan) instead of `fetch spans` (many GB).

---

## Cloud cost model

There is **no per-cloud-service billing SKU** in Dynatrace. Cloud monitoring cost has two parts:

1. **Cloud hosts** running OneAgent (EC2 / Azure VM / GCE) → billed as Full-Stack / Infrastructure.
   These live in **Infrastructure & K8s** only (showing them in Cloud would double-count).
2. **Cloud services** (RDS, Lambda, S3 …) monitored via CloudWatch / Azure Monitor / Google Cloud →
   no agent, billed by the **metric data points they ingest** (Davis Data Units,
   `builtin:billing.ddu.metrics.byEntity`, under "Metrics – Ingest & Process").

The **Cloud** tab represents the **direct integration** only — service-metric (DDU) consumption per
service, populating once an integration is connected.

---

## Cross-cutting mechanisms

- **Timeframe** — Strato's native `TimeframeSelector`; `from` / `to` are injected into every query (`dqlFrom` / `dqlTo`).
- **Currency** — `CurrencyContext` formats values in the rate card's native currency (no FX conversion).
- **i18n** — `LanguageContext` + `i18n/strings.ts`; the EN/PT-BR toggle switches **explanatory text only**. Capability names and units stay in English (they mirror Dynatrace's billing terms).
- **Run-rate projection** — monthly/annual use a fixed trailing-30-day basis, so they don't shift with the viewing window.
- **Calibration** — every cost figure outside Billing is multiplied by its capability's official/estimate factor, so no two tabs disagree.

### Keeping the app itself cheap

CostLens bills like any other Grail consumer, so its own scan is treated as a feature:

- Almost everything reads **`dt.system.events` (~0 GB)** — log/span/event counts come from
  `BILLING_USAGE_EVENT` fields, not from `fetch logs` / `fetch spans`.
- The **top-offender panels** (Observability, Applications) are the only queries that scan raw data.
  They start **parked behind a "Load top contributors" button** — opening a tab costs nothing; the
  6h raw scan runs only when someone asks for the ranking.
- `useDql` keeps a module-level **query cache (10 min TTL, promise dedup)**, so identical DQL issued
  by several tabs executes once. It also takes an `enabled` flag, which is what gates the panels above.
- The Billing tab publishes an **estimate of what running the app costs**, priced from the Log Query rate.

> This wasn't theoretical: before gating, the app appeared in its own repeated-queries detector —
> its offender panels were re-running a 465 GiB scan on every tab open.

---

## Project structure

```
costlens/
├── app.config.json            ← App manifest (committed: scopes, icon, plugins; set environmentUrl)
├── main.tsx                   ← AppEngine entry point
├── api/
│   └── get-rate-card.function.ts   ← App Function: OAuth → rate card + official cost
├── workflows/                 ← optional: daily per-tenant billing export to a central tenant
├── settings/
│   └── schemas/               ← rate-card-settings schema (OAuth config UI)
└── ui/app/
    ├── App.tsx                ← Layout, sidebar nav, one billing window for every tab, error boundaries
    ├── queries.ts             ← All DQL queries (one function per metric)
    ├── types.ts               ← TimeRangeOption / TIME_RANGE_OPTIONS / binForHours
    ├── context/
    │   ├── CurrencyContext.tsx
    │   └── LanguageContext.tsx
    ├── hooks/
    │   ├── useDql.ts          ← queryExecute wrapper + session cache + `enabled` gate
    │   ├── useRateCard.ts     ← app function; rates + official cost per capability + budget
    │   ├── useBillingPeriod.ts    ← the fixed Account-Management billing window
    │   ├── useCostCalibration.ts  ← official ÷ estimate factor, applied app-wide
    │   ├── useCostAllocation.ts   ← cost center / product tiles + coverage
    │   ├── useQueryCost.ts        ← query spend by dashboard / user / app + waste
    │   ├── useCostModel.ts        ← shared cost model (4 cached dt.system.events queries)
    │   ├── usePeriodComparison.ts ← week-over-week / 30d-over-30d per capability
    │   └── useCapabilityCosts.ts
    ├── utils/
    │   ├── costEngine.ts      ← quantity × price per unit
    │   ├── costSignals.ts     ← area grouping + automatic signals (growth, new, spike…)
    │   └── settingsLink.ts    ← rate-card settings + dashboard deep links
    ├── constants/rateCard.ts  ← default rate card, units, name normalization
    ├── i18n/                  ← UI strings (English) + kpiInfo helper
    ├── components/
    │   ├── cockpit/           ← CostHero, CostFlow (Sankey), SignalsPanel, CapabilityRanking,
    │   │                        PeriodCompare, DomainCostSummary, Sparkline
    │   ├── ConsumptionChart.tsx   ← animated area chart (avg, peak, trend, tooltip)
    │   └── CollapsibleSection, ErrorBoundary, GlobalStyles, KpiCard…
    └── pages/                 ← CostCockpit, Infrastructure (+ Cloud), ObservabilityApps
                                 (Observability + Applications), BillingOverview,
                                 CostAllocation, QueryCost, detail sheets
```

---

## Setup

### Prerequisites

- Node.js 18+
- A Dynatrace environment with AppEngine
- `dt-app` CLI (`npm install -g @dynatrace/dt-app`)

### Configure and run

`app.config.json` is committed with the full, working config (scopes, icon,
plugins, app name). Just point it at your tenant and deploy — no secrets live in
it (OAuth tokens are kept in the gitignored `.dt-app/`).

```bash
# edit app.config.json → set "environmentUrl" to your tenant
npm install
npm start        # dev server
npm run deploy   # deploy to the environmentUrl
npm run uninstall # remove from the environment
```

### Enable the account rate card

See [How the account rate card is captured](#how-the-account-rate-card-is-captured).

---

## Required scopes

| Scope | Used for |
|-------|----------|
| `storage:logs:read` / `spans:read` / `events:read` / `bizevents:read` | Consumption queries |
| `storage:metrics:read` | Billing metric timeseries |
| `storage:entities:read` | Host / K8s / cloud entity queries |
| `storage:buckets:read` | Bucket listing |
| `storage:system:read` | `dt.system.events` billing data |
| `environment-api:metrics:read` | Environment API metric access |
| `app-settings:objects:read` | Read the rate-card settings object |
| `document:documents:read` | Resolve dashboard IDs to names in Query Cost |

---

## Validation

Quantities and the cost methodology were cross-checked against Dynatrace's own data on two tenants
via the **MCP server** and **dtctl**: per-capability billed quantities match the Cost Management
breakdown exactly, and the reconstructed total lands within ~1%/day of the **Dynatrace Official Cost**
(the gap is purely the different billing window). The `BILLING_USAGE_EVENT` source is the same
metering that feeds Dynatrace's official Cost Management.

---

## Notes

- `dt.system.events` billing data can lag real-time consumption by a few hours.
- Trial / sprint tenants typically have no real contract or subscription cost, so the account rate card and Official Cost may be unavailable there — the app falls back to default (USD) pricing, and calibration is skipped (factor 1).
- The per-capability / per-offender figures are an estimate for granular attribution; the **Dynatrace Official Cost** KPI is the authoritative number.
- **Cost Allocation is not retroactive.** On a tenant with no `dt.cost.*` tagging the tab renders its setup empty state rather than a misleading zero.
- **Query Cost shows user email addresses.** The data already lives in the billing events and is visible to anyone with billing access, but treat it as a cost signal for fixing queries, not as individual performance monitoring — in practice the offender is usually a dashboard tile, not a person.

---

## License

[MIT](LICENSE) — free to use, modify and distribute, including commercially, as long as the
copyright and license notice are kept. Provided "as is", without warranty.

CostLens is a community project and is not an official Dynatrace product. Dynatrace is a trademark
of Dynatrace LLC.
