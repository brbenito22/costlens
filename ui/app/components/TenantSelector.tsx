import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { ACCOUNT_SCOPE, useTenant } from "../context/TenantContext";
import { useCurrency } from "../context/CurrencyContext";
import { useRateCard } from "../hooks/useRateCard";

/** Why the selector is locked to this tenant (no per-tenant split available). */
function lockedReason(source: string, envCount: number, diag: string | null, loading: boolean): string {
  if (loading) return "Loading tenants…";
  if (source !== "account") return "Configure the account rate card (Billing → Configure rate card) to list the account's tenants";
  if (envCount === 1) return "Account Management returned a single tenant for this subscription";
  return `Tenant list unavailable — see Billing → Diagnostics${diag ? ` (${diag.slice(0, 90)}${diag.length > 90 ? "…" : ""})` : ""}`;
}

/**
 * Account / tenant selector, on top of every tab. "Whole account" sums every
 * tenant, like Account Management's default Cost & Usage view; picking a
 * tenant shows only its cost. When the per-tenant split is not available the
 * selector stays visible, locked to this tenant, and says why.
 */
export const TenantSelector: React.FC = () => {
  const t = useTenant();
  const rc = useRateCard();
  const { money } = useCurrency();
  if (!t.multiTenant) {
    return (
      <Flex alignItems="center" gap={12} flexWrap="wrap" style={{ padding: "16px 24px 0", maxWidth: 1480 }}>
        <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Scope
        </Text>
        <select
          aria-label="Account or tenant"
          disabled
          value="current"
          style={{ minWidth: 320, padding: "8px 14px", borderRadius: 12, border: `1px solid ${Colors.Border.Neutral.Default}`, background: Colors.Background.Surface.Default, color: Colors.Text.Neutral.Subdued, fontSize: 14, fontWeight: 600, opacity: 0.8 }}
        >
          <option value="current">This tenant{t.currentEnvId ? ` (${t.currentEnvId})` : ""}</option>
        </select>
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
          {lockedReason(rc.source, rc.environmentCosts.length, rc.environmentCostsDiag, rc.isLoading)}
        </Text>
      </Flex>
    );
  }

  const accountTotal = t.options.reduce((s, o) => s + o.total, 0);
  const billing = t.accountAllowed;
  return (
    <Flex alignItems="center" gap={12} flexWrap="wrap" style={{ padding: "16px 24px 0", maxWidth: 1480 }}>
      <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {billing ? "Scope" : "Tenant"}
      </Text>
      <select
        aria-label="Account or tenant"
        value={t.scope}
        onChange={(e) => t.setScope(e.target.value)}
        style={{
          minWidth: 320,
          padding: "8px 36px 8px 14px",
          borderRadius: 12,
          border: `1px solid ${Colors.Border.Neutral.Default}`,
          background: Colors.Background.Surface.Default,
          color: Colors.Text.Neutral.Default,
          fontSize: 14,
          fontWeight: 600,
          cursor: "pointer",
          appearance: "auto",
        }}
      >
        {billing && <option value={ACCOUNT_SCOPE}>Whole account · {t.options.length} tenants · {money(accountTotal)}</option>}
        {t.options.map((o) => (
          <option key={o.id} value={o.id}>
            {billing ? `${o.label} · ${money(o.total)}` : o.label}
          </option>
        ))}
      </select>
      {!billing && (
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
          Every value on this page is for the selected tenant only. The whole-account total is on the Billing tab.
        </Text>
      )}
      {!t.isCurrent && billing && (
        <span
          style={{
            fontSize: 12,
            fontWeight: 600,
            borderRadius: 999,
            padding: "4px 12px",
            color: Colors.Text.Primary.Default,
            background: Colors.Background.Container.Primary.Default,
          }}
        >
          Official Account Management cost · Grail detail only for this tenant
        </span>
      )}
    </Flex>
  );
};

/**
 * Wraps content that is built from THIS tenant's Grail data (inventories,
 * ingestion volumes, query attribution…). For another tenant or the whole
 * account it shows a short explanation instead of misleading numbers.
 */
export const GrailOnly: React.FC<{ what: string; children: React.ReactNode }> = ({ what, children }) => {
  const t = useTenant();
  if (t.isCurrent) return <>{children}</>;
  const current = t.options.find((o) => o.isCurrent);
  return (
    <div
      style={{
        borderRadius: 16,
        padding: "16px 20px",
        border: `1px dashed ${Colors.Border.Neutral.Default}`,
        display: "flex",
        alignItems: "center",
        gap: 16,
        flexWrap: "wrap",
      }}
    >
      <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, flex: 1, minWidth: 260, lineHeight: 1.5 }}>
        {what} comes from this tenant&apos;s own Grail data, so it is only available when <strong>{current?.label ?? "this tenant"}</strong> is
        selected. Costs above are the official Account Management values for <strong>{t.scopeLabel}</strong>.
      </Text>
      {current && (
        <button
          type="button"
          onClick={() => t.setScope(current.id)}
          style={{ border: `1px solid ${Colors.Border.Primary.Accent}`, background: "transparent", color: Colors.Text.Primary.Default, borderRadius: 999, padding: "6px 14px", fontWeight: 600, cursor: "pointer" }}
        >
          Switch to this tenant
        </button>
      )}
    </div>
  );
};
