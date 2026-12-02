import React, { useState } from "react";
import { Page, AppHeader } from "@dynatrace/strato-components-preview/layouts";
import {
  ContainerIcon,
  AnalyticsIcon,
  HostsIcon,
  ListIcon,
  PieChartIcon,
  QueryTreeIcon,
  MoneyIcon,
} from "@dynatrace/strato-icons";
import { CostCockpit }     from "./pages/CostCockpit";
import { GlobalStyles }    from "./components/GlobalStyles";
import { ErrorBoundary }   from "./components/ErrorBoundary";
import { TenantProvider, useTenant } from "./context/TenantContext";
import { TenantSelector, GrailOnly } from "./components/TenantSelector";
import { ScopedBilling } from "./components/cockpit/ScopedBilling";
import { Infrastructure }  from "./pages/Infrastructure";
import { ObservabilityApps } from "./pages/ObservabilityApps";
import { BillingOverview } from "./pages/BillingOverview";
import { CostAllocation }  from "./pages/CostAllocation";
import { QueryCost }       from "./pages/QueryCost";
import { SidebarNav, type SidebarNavEntry } from "./components/SidebarNav";
import { CurrencyProvider, useCurrency } from "./context/CurrencyContext";
import { LanguageProvider } from "./context/LanguageContext";
import { useRateCard } from "./hooks/useRateCard";
import { useBillingPeriod } from "./hooks/useBillingPeriod";
import type { TimeRangeOption } from "./types";

/**
 * Drives the display currency from the account's real billing currency.
 * Prefers the authoritative Subscription-API cost currency, then the rate
 * card currency, so a BRL account shows BRL automatically.
 */
const CurrencySync: React.FC = () => {
  const rateCard = useRateCard();
  const { currency, setCurrency } = useCurrency();
  React.useEffect(() => {
    if (rateCard.isLoading) return;
    const detected = rateCard.officialCost?.currency || rateCard.currency;
    if (detected && detected !== currency) setCurrency(detected);
  }, [rateCard.isLoading, rateCard.officialCost, rateCard.currency, currency, setCurrency]);
  return null;
};

const ICON_SIZE = 18;


interface NavEntry extends SidebarNavEntry {
  render: (tr: TimeRangeOption) => React.ReactNode;
}

/** Billing: full Grail-based view for this tenant, official-cost view for other scopes. */
const BillingTab: React.FC<{ timeRange: TimeRangeOption }> = ({ timeRange }) =>
  useTenant().isCurrent ? <BillingOverview timeRange={timeRange} /> : <ScopedBilling />;

/** Tabs built only from this tenant's Grail data. */
const ScopedTab: React.FC<{ what: string; children: React.ReactNode }> = ({ what, children }) =>
  useTenant().isCurrent ? <>{children}</> : <div style={{ padding: 24 }}><GrailOnly what={what}>{children}</GrailOnly></div>;

const NAV: NavEntry[] = [
  { key: "cockpit",        label: "Cost Cockpit",         icon: <MoneyIcon size={ICON_SIZE} />,     render: () => <CostCockpit /> },
  { key: "infrastructure", label: "Infra & Cloud",        icon: <ContainerIcon size={ICON_SIZE} />, render: (tr) => <Infrastructure timeRange={tr} /> },
  { key: "observability",  label: "Observability & Apps", icon: <AnalyticsIcon size={ICON_SIZE} />, render: (tr) => <ObservabilityApps timeRange={tr} /> },
  { key: "billing",        label: "Billing",              icon: <ListIcon size={ICON_SIZE} />,      render: (tr) => <BillingTab timeRange={tr} /> },
  { key: "allocation",     label: "Cost Allocation",      icon: <PieChartIcon size={ICON_SIZE} />,  render: () => <ScopedTab what="Cost allocation by cost center / product"><CostAllocation /></ScopedTab> },
  { key: "querycost",      label: "Query Cost",           icon: <QueryTreeIcon size={ICON_SIZE} />, render: () => <ScopedTab what="Query cost attribution"><QueryCost /></ScopedTab> },
];

export const App: React.FC = () => {
  const [activeKey, setActiveKey] = useState<string>("cockpit");
  // ONE window for every tab — the Account Management billing period (or the
  // trailing 30 days without the account rate card). No timeframe picker, so
  // values can never drift from the official Cost & Usage view.
  const { range: timeRange } = useBillingPeriod();
  const active = NAV.find((n) => n.key === activeKey) ?? NAV[0];
  const topRef = React.useRef<HTMLDivElement>(null);
  // Each tab opens at its top — otherwise the scroll position of the previous tab carries over.
  React.useEffect(() => { topRef.current?.scrollIntoView({ block: "start" }); }, [activeKey]);

  return (
    <LanguageProvider>
    <CurrencyProvider>
    <CurrencySync />
    <GlobalStyles />
    <TenantProvider allowAccount={activeKey === "billing"}>
    <Page>
      {/* ── App Header ── */}
      <Page.Header>
        <AppHeader>
          <AppHeader.NavItems>
            <AppHeader.AppNavLink href="/" />
          </AppHeader.NavItems>
        </AppHeader>
      </Page.Header>

      {/* ── Sidebar navigation ── */}
      <Page.Sidebar resizable={false}>
        <SidebarNav
          title="CostLens"
          entries={NAV}
          activeKey={activeKey}
          onSelect={setActiveKey}
        />
      </Page.Sidebar>

      {/* ── Main content ── */}
      <Page.Main>
        <div ref={topRef} />
        <TenantSelector />
        <div style={{ height: 8 }} />
        <ErrorBoundary key={activeKey} label={active.label}>{active.render(timeRange)}</ErrorBoundary>
      </Page.Main>
    </Page>
    </TenantProvider>
    </CurrencyProvider>
    </LanguageProvider>
  );
};
