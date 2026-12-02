import React, { createContext, useContext, useMemo, useState } from "react";
import { getEnvironmentId } from "@dynatrace-sdk/app-environment";
import { useRateCard } from "../hooks/useRateCard";
import type { EnvironmentCost } from "../constants/rateCard";

/** "account" = every tenant of the account summed (Account Management's default view). */
export const ACCOUNT_SCOPE = "account";

export interface TenantOption {
  id: string;
  label: string;
  total: number;
  isCurrent: boolean;
}

interface TenantState {
  /** Selected scope: ACCOUNT_SCOPE or an environment id. */
  scope: string;
  setScope: (s: string) => void;
  /** Id of the tenant this app is running in. */
  currentEnvId: string;
  /** True when the account has more than one tenant (selector is shown). */
  multiTenant: boolean;
  /** True when the selection is the tenant the app runs in (Grail detail available). */
  isCurrent: boolean;
  options: TenantOption[];
  /** Official cost of the selected tenant(s), or null when the selection is the current tenant without split data. */
  selectedEnvironments: EnvironmentCost[];
  scopeLabel: string;
  /** Short name of the selected tenant (no "(this tenant)" suffix). */
  tenantName: string;
  /** True on the Billing tab — the only place the whole-account total is offered. */
  accountAllowed: boolean;
}

const TenantContext = createContext<TenantState | null>(null);

function currentId(): string {
  try {
    return getEnvironmentId();
  } catch {
    return "";
  }
}

const shortId = (id: string) => (id.length > 12 ? `${id.slice(0, 8)}…` : id);

/**
 * Tenant scope for the whole app. Defaults to the tenant the app runs in, so
 * single-tenant accounts behave exactly as before. With more than one tenant
 * in the account, the user can pick another tenant or the whole account —
 * those views use the official Account Management cost per environment.
 */
export const TenantProvider: React.FC<{ children: React.ReactNode; allowAccount?: boolean }> = ({ children, allowAccount = false }) => {
  const { environmentCosts } = useRateCard();
  const rawEnvId = useMemo(currentId, []);
  // The cost API's environmentId should equal the tenant id; fall back to the
  // environment URL (account-env-read) so "this tenant" is still recognised.
  const currentEnvId = useMemo(() => {
    const hit = environmentCosts.find((e) => e.environmentId === rawEnvId || (rawEnvId && e.url?.includes(rawEnvId)));
    return hit?.environmentId ?? rawEnvId;
  }, [environmentCosts, rawEnvId]);
  const [picked, setScope] = useState<string | null>(null);
  // Always opens on THIS tenant (full Grail detail); "Whole account" and the
  // other tenants stay one click away in the selector.
  const scope = picked ?? (currentEnvId || ACCOUNT_SCOPE);

  const value = useMemo<TenantState>(() => {
    const multiTenant = environmentCosts.length > 1;
    const options: TenantOption[] = environmentCosts.map((e) => ({
      id: e.environmentId,
      label: `${e.name ?? shortId(e.environmentId)}${e.environmentId === currentEnvId ? " (this tenant)" : ""}`,
      total: e.total,
      isCurrent: e.environmentId === currentEnvId,
    }));
    // Whole account is offered on the Billing tab only; elsewhere every number is ONE tenant.
    const fallback = options.find((o) => o.isCurrent)?.id ?? options[0]?.id ?? (currentEnvId || ACCOUNT_SCOPE);
    const wanted = scope === ACCOUNT_SCOPE && !allowAccount ? fallback : scope;
    const effective = multiTenant ? wanted : currentEnvId || ACCOUNT_SCOPE;
    const isCurrent = !multiTenant || effective === currentEnvId;
    // Single-tenant account: the only slice IS this tenant, whatever its id looks like.
    const selectedEnvironments = !multiTenant || effective === ACCOUNT_SCOPE
      ? environmentCosts
      : environmentCosts.filter((e) => e.environmentId === effective);
    const scopeLabel =
      effective === ACCOUNT_SCOPE
        ? `Whole account (${environmentCosts.length} tenants)`
        : options.find((o) => o.id === effective)?.label ?? "This tenant";
    const env = environmentCosts.find((e) => e.environmentId === (effective === ACCOUNT_SCOPE ? "" : effective));
    const tenantName = env?.name ?? (effective === ACCOUNT_SCOPE ? "Whole account" : effective && effective !== ACCOUNT_SCOPE ? shortId(effective) : "This tenant");
    return { scope: effective, setScope, currentEnvId, multiTenant, isCurrent, options, selectedEnvironments, scopeLabel, tenantName, accountAllowed: allowAccount };
  }, [environmentCosts, currentEnvId, scope, allowAccount]);

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
};

export function useTenant(): TenantState {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within a TenantProvider");
  return ctx;
}
