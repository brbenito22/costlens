import React from "react";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useRateCard } from "../hooks/useRateCard";
import { useTenant } from "../context/TenantContext";
import { rateSourceLabel } from "../constants/rateCard";
import { CollapsibleSection } from "./CollapsibleSection";

const Row: React.FC<{ label: string; value: React.ReactNode; ok?: boolean }> = ({ label, value, ok }) => (
  <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 12, padding: "8px 0", borderTop: `1px solid ${Colors.Border.Neutral.Default}` }}>
    <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Subdued }}>{label}</Text>
    <Text textStyle="small" style={{ color: ok === false ? Colors.Text.Warning.Default : Colors.Text.Neutral.Default, wordBreak: "break-word" }}>
      {value}
    </Text>
  </div>
);

/**
 * What the Account Management APIs returned — so a customer can send one
 * screenshot when numbers or the tenant selector look wrong, without anyone
 * logging into their environment. Shows no secrets: only sources, counts,
 * periods and API error texts.
 */
export const CostDiagnostics: React.FC = () => {
  const rc = useRateCard();
  const tenant = useTenant();
  const isAccount = rc.source === "account";
  return (
    <CollapsibleSection title="Diagnostics" summary="Where the numbers come from — send a screenshot of this section if something looks wrong">
      <div>
        <Row label="Price source" value={rateSourceLabel(rc.source)} ok={isAccount} />
        <Row
          label="Official cost (AM)"
          value={rc.officialCost ? `ok · period since ${rc.officialCost.periodFrom ?? "?"} · ${rc.officialCost.currency}` : rc.officialCostDiag ?? (isAccount ? "not returned" : "needs the account rate card (OAuth client)")}
          ok={Boolean(rc.officialCost)}
        />
        <Row label="Official per capability" value={`${rc.officialByCap.size} capabilities`} ok={rc.officialByCap.size > 0} />
        <Row
          label="Tenant split"
          value={rc.environmentCostsDiag ?? (isAccount ? "not returned" : "needs the account rate card (OAuth client with account-uac-read)")}
          ok={rc.environmentCosts.length > 1}
        />
        <Row label="Tenants found" value={rc.environmentCosts.map((e) => e.name ?? e.environmentId).join(", ") || "none"} ok={rc.environmentCosts.length > 1} />
        <Row
          label="This tenant"
          value={`${tenant.currentEnvId || "unknown"} · ${tenant.options.some((o) => o.isCurrent) ? "matched in the split" : "not matched in the split"}`}
          ok={!tenant.multiTenant || tenant.options.some((o) => o.isCurrent)}
        />
        {rc.error && <Row label="Rate card notice" value={rc.error} ok={false} />}
      </div>
    </CollapsibleSection>
  );
};
