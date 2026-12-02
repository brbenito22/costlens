/**
 * Text of the "i" overlay on every cost tile — what the number is, where it
 * comes from and how it is calculated. Kept in one place so the cockpit, the
 * area tabs and the Billing tab explain the same number the same way.
 */
export const TILE_INFO = {
  spend: "Official cost of the selected tenant from the start of the current billing period until today, as booked by Account Management (Subscription API). It is the same value Account Management shows for this tenant. The whole-account total is shown only on the Billing tab.",
  accountSpend: "Official cost of every tenant in the account from the start of the current billing period until today (Account Management, Subscription API), including cost booked at account level and not tied to a tenant.",
  areaSpend: "Official cost of the capabilities in this area for the selected tenant, from the start of the billing period until today. The percentage is this area's share of the tenant's total spend.",
  trend: "Official cost of the last 30 days compared with the 30 days before (both from Account Management). Positive = spending more; up to ±0.5% counts as stable. Below the value: the cost of each window with its dates.",
  forecast: "Expected cost for one month: the official cost of the last 30 days normalized to a 730-hour month (× 730/720). Below it, the 7-day run-rate uses only the official cost of the last 7 complete days (UTC) × 30/7, so it reacts faster to recent changes.",
  top: "The capability with the highest official cost in the billing period, and its share of the selected total. A high percentage means one capability drives most of the bill.",
  signals: "Automatic checks on the official cost per capability: critical = grew 50% or more vs the previous 30 days; attention = grew 15% or more, is new this period, or its last full day was 1.8× the daily median. Capabilities under 1% of the spend are ignored. Click to see the list.",
  annual: "Monthly forecast × 12 — what a full year costs if spending stays at the level of the last 30 days.",
} as const;
