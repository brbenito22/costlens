import React, { useMemo, useState } from "react";
import { Overview } from "./Overview";
import { DomainCostSummary } from "../components/cockpit/DomainCostSummary";
import { CollapsibleSection } from "../components/CollapsibleSection";
import { GrailOnly } from "../components/TenantSelector";
import { Flex, Grid, Divider } from "@dynatrace/strato-components/layouts";
import { Heading } from "@dynatrace/strato-components/typography";
import { MeterbarIcon } from "@dynatrace/strato-icons";
import { KpiCard } from "../components/KpiCard";
import { ConsumptionChart } from "../components/ConsumptionChart";
import { PageHeader } from "../components/PageHeader";
import { TopContributors, type ContributorRow } from "../components/TopContributors";
import {
  useDql,
  toChartSeries,
  seriesTotal,
  formatCount,
  perHour,
  formatRatePerHour,
} from "../hooks/useDql";
import {
  logsCountQuery,
  logIngestGibHourlyQuery,
  spansCountQuery,
  tracesQueryGibQuery,
  eventsCountQuery,
  bizeventsCountQuery,
  topLogSourcesQuery,
  topSpanOpsQuery,
  topEventKindsQuery,
  topBizTypesQuery,
} from "../queries";
import { chartColor } from "../constants/palette";
import { CapabilityCostPanel } from "../components/CapabilityCostPanel";
import { tabIncludes } from "../constants/capabilityInfo";
import { useCapabilityCosts } from "../hooks/useCapabilityCosts";
import { useCurrency } from "../context/CurrencyContext";
import { useLang } from "../context/LanguageContext";
import { kpiInfo } from "../i18n/kpiInfo";
import { fmtGib } from "../utils/format";
import type { TimeRangeOption } from "../types";

interface ObservabilityProps {
  timeRange: TimeRangeOption;
}

const consumptionIcon = <MeterbarIcon style={{ width: 16, height: 16 }} />;

const toRows = (data: Record<string, unknown>[] | null): ContributorRow[] =>
  (data ?? []).map((r) => ({ name: String(r.name ?? "(unspecified)"), value: Number(r.value ?? 0) }));

const ObservabilityDetail: React.FC<ObservabilityProps> = ({ timeRange }) => {
  // Volume series
  const logsCountQ = useDql(useMemo(() => logsCountQuery(timeRange),          [timeRange]));
  const logGibQ    = useDql(useMemo(() => logIngestGibHourlyQuery(timeRange), [timeRange]));
  const spansQ     = useDql(useMemo(() => spansCountQuery(timeRange),         [timeRange]));
  const tracesQryQ = useDql(useMemo(() => tracesQueryGibQuery(timeRange),     [timeRange]));
  const eventsQ    = useDql(useMemo(() => eventsCountQuery(timeRange),        [timeRange]));
  const bizQ       = useDql(useMemo(() => bizeventsCountQuery(timeRange),     [timeRange]));

  // Top contributors (biggest offenders) — gated behind a click: these are the
  // only queries in the app that scan raw logs/spans/events (billable GiB), so
  // they don't run on tab open. One switch covers all four panels: whoever
  // wants the ranking wants the whole picture, and a single decision point
  // keeps the cost intentional.
  const [offendersOn, setOffendersOn] = useState(false);
  const topLogsQ   = useDql(useMemo(() => topLogSourcesQuery(timeRange), [timeRange]), offendersOn);
  const topSpansQ  = useDql(useMemo(() => topSpanOpsQuery(timeRange),    [timeRange]), offendersOn);
  const topEventsQ = useDql(useMemo(() => topEventKindsQuery(timeRange), [timeRange]), offendersOn);
  const topBizQ    = useDql(useMemo(() => topBizTypesQuery(timeRange),   [timeRange]), offendersOn);

  // Billing cost per capability group
  const costs = useCapabilityCosts(timeRange);
  const { money } = useCurrency();
  const { t } = useLang();
  const logCost   = costs.costForPrefix("Log Management");
  const traceCost = costs.costForPrefix("Traces");
  const eventCost = costs.costForPrefix("Events");
  const shareCost = (total: number) => (sharePct: number) => money((total * sharePct) / 100);
  const offenderGate = { active: offendersOn, onLoad: () => setOffendersOn(true), note: t("gate.note"), cta: t("gate.cta") };

  const logsCountSeries = useMemo(() => toChartSeries(logsCountQ.data, "interval", "count"), [logsCountQ.data]);
  const logGibSeries    = useMemo(() => toChartSeries(logGibQ.data,    "interval", "val"),   [logGibQ.data]);
  const spansSeries     = useMemo(() => toChartSeries(spansQ.data,     "interval", "count"), [spansQ.data]);
  const tracesQrySeries = useMemo(() => toChartSeries(tracesQryQ.data, "interval", "val"),   [tracesQryQ.data]);
  const eventsSeries    = useMemo(() => toChartSeries(eventsQ.data,    "interval", "count"), [eventsQ.data]);
  const bizSeries       = useMemo(() => toChartSeries(bizQ.data,       "interval", "count"), [bizQ.data]);

  const totalLogs   = seriesTotal(logsCountSeries);
  const totalLogGib = seriesTotal(logGibSeries);
  const totalSpans  = seriesTotal(spansSeries);
  const totalTrace  = seriesTotal(tracesQrySeries);
  const totalEvents = seriesTotal(eventsSeries);
  const totalBiz    = seriesTotal(bizSeries);

  const H = timeRange.hours;

  return (
    <Flex flexDirection="column" gap={24}>

      {/* ════════ LOG MANAGEMENT ════════ */}
      <Heading level={3}>Log Management</Heading>
      <Flex gap={12} flexWrap="wrap">
        <KpiCard label="Log Records" value={formatCount(totalLogs)} subLabel={`${formatRatePerHour(perHour(totalLogs, H), "rec")}/h`} isLoading={logsCountQ.isLoading} error={logsCountQ.error} icon={consumptionIcon} info={kpiInfo(t, "logRecords")} />
        <KpiCard label="Log Ingest Volume" value={fmtGib(totalLogGib)} subLabel={`${fmtGib(perHour(totalLogGib, H))}/h`} isLoading={logGibQ.isLoading} error={logGibQ.error} colorVariant="positive" icon={consumptionIcon} info={kpiInfo(t, "logIngestVolume")} />
        <KpiCard label="Log Billing Cost" value={costs.isLoading ? "…" : money(logCost)} subLabel={`last ${H}h · ingest+query+retain`} isLoading={costs.isLoading} error={costs.error} colorVariant="critical" icon={consumptionIcon} info={kpiInfo(t, "logBillingCost")} />
      </Flex>
      <Grid gridTemplateColumns="repeat(auto-fit, minmax(420px, 1fr))" gap={16}>
        <ConsumptionChart title="Log Ingest Volume" series={logsCountSeries} unit="GiB" isLoading={logsCountQ.isLoading} error={logsCountQ.error} color={chartColor(0)} />
        <TopContributors title="Top Log Sources (6h)" unit="cost" color={chartColor(0)} rows={toRows(topLogsQ.data)} isLoading={topLogsQ.isLoading} error={topLogsQ.error} truncateStart sectionCost={costs.isLoading ? undefined : money(logCost)} costForShare={shareCost(logCost)} gate={offenderGate} />
      </Grid>

      <Divider />

      {/* ════════ DISTRIBUTED TRACING ════════ */}
      <Heading level={3}>Distributed Tracing</Heading>
      <Flex gap={12} flexWrap="wrap">
        <KpiCard label="Spans Ingested" value={formatCount(totalSpans)} subLabel={`${formatRatePerHour(perHour(totalSpans, H), "spans")}/h`} isLoading={spansQ.isLoading} error={spansQ.error} colorVariant="warning" icon={consumptionIcon} info={kpiInfo(t, "spansIngested")} />
        <KpiCard label="Trace Query Volume" value={fmtGib(totalTrace)} subLabel={`${fmtGib(perHour(totalTrace, H))}/h`} isLoading={tracesQryQ.isLoading} error={tracesQryQ.error} icon={consumptionIcon} info={kpiInfo(t, "traceQueryVolume")} />
        <KpiCard label="Trace Billing Cost" value={costs.isLoading ? "…" : money(traceCost)} subLabel={`last ${H}h · ingest+query`} isLoading={costs.isLoading} error={costs.error} colorVariant="critical" icon={consumptionIcon} info={kpiInfo(t, "traceBillingCost")} />
      </Flex>
      <Grid gridTemplateColumns="repeat(auto-fit, minmax(420px, 1fr))" gap={16}>
        <ConsumptionChart title="Spans Ingested" series={spansSeries} unit="spans" isLoading={spansQ.isLoading} error={spansQ.error} color={chartColor(3)} />
        <TopContributors title="Top Span Operations (6h)" unit="cost" color={chartColor(3)} rows={toRows(topSpansQ.data)} isLoading={topSpansQ.isLoading} error={topSpansQ.error} sectionCost={costs.isLoading ? undefined : money(traceCost)} costForShare={shareCost(traceCost)} gate={offenderGate} />
      </Grid>

      <Divider />

      {/* ════════ EVENTS ════════ */}
      <Heading level={3}>Events</Heading>
      <Flex gap={12} flexWrap="wrap">
        <KpiCard label="Events" value={formatCount(totalEvents)} subLabel={`${formatRatePerHour(perHour(totalEvents, H), "ev")}/h`} isLoading={eventsQ.isLoading} error={eventsQ.error} colorVariant="warning" icon={consumptionIcon} info={kpiInfo(t, "events")} />
        <KpiCard label="Events Billing Cost" value={costs.isLoading ? "…" : money(eventCost)} subLabel={`last ${H}h · ingest+query+retain`} isLoading={costs.isLoading} error={costs.error} colorVariant="critical" icon={consumptionIcon} info={kpiInfo(t, "eventsBillingCost")} />
      </Flex>
      <Grid gridTemplateColumns="repeat(auto-fit, minmax(420px, 1fr))" gap={16}>
        <ConsumptionChart title="Event Ingest Volume" series={eventsSeries} unit="GiB" isLoading={eventsQ.isLoading} error={eventsQ.error} color={chartColor(5)} />
        <TopContributors title="Events by Kind (6h)" unit="cost" color={chartColor(5)} rows={toRows(topEventsQ.data)} isLoading={topEventsQ.isLoading} error={topEventsQ.error} sectionCost={costs.isLoading ? undefined : money(eventCost)} costForShare={shareCost(eventCost)} gate={offenderGate} />
      </Grid>

      <Divider />

      {/* ════════ BUSINESS EVENTS ════════ */}
      <Heading level={3}>Business Events</Heading>
      <Flex gap={12} flexWrap="wrap">
        <KpiCard label="Business Events" value={formatCount(totalBiz)} subLabel={`${formatRatePerHour(perHour(totalBiz, H), "biz")}/h`} isLoading={bizQ.isLoading} error={bizQ.error} colorVariant="positive" icon={consumptionIcon} info={kpiInfo(t, "businessEvents")} />
      </Flex>
      <Grid gridTemplateColumns="repeat(auto-fit, minmax(420px, 1fr))" gap={16}>
        <ConsumptionChart title="Business Events" series={bizSeries} unit="bizevents" isLoading={bizQ.isLoading} error={bizQ.error} color={chartColor(7)} />
        <TopContributors title="Top Business Event Types (6h)" unit="events" color={chartColor(7)} rows={toRows(topBizQ.data)} isLoading={topBizQ.isLoading} error={topBizQ.error} gate={offenderGate} />
      </Grid>
    </Flex>
  );
};

const includeObservability = (cap: string) => ["log management", "traces", "events", "business events"].some((p) => cap.toLowerCase().startsWith(p));

/** Observability — cost first (cockpit pattern), volumes and offenders on demand. */
export const Observability: React.FC<ObservabilityProps> = ({ timeRange }) => (
  <Flex flexDirection="column" gap={24} padding={24} style={{ maxWidth: 1480 }}>
    <PageHeader title="Observability" subtitle="What logs, traces, events and business events cost, what changed, and where the volume comes from." />
    <DomainCostSummary area="Observability data" include={includeObservability} />
    <CollapsibleSection title="Ingestion volumes & top contributors" summary="Volume per signal over the billing window and the biggest sources (top contributors scan raw data only when you ask)">
      <ObservabilityDetail timeRange={timeRange} />
    </CollapsibleSection>
    <CollapsibleSection title="Week-over-week ingestion" summary="Ingestion rate, monitored hosts/services and this week vs last week (formerly the Ingestion tab)">
      <Overview timeRange={timeRange} embedded />
    </CollapsibleSection>
  </Flex>
);

export { includeObservability };

/** Observability area body (no page chrome) — rendered inside "Observability & Apps". */
export const ObservabilityArea: React.FC<ObservabilityProps> = ({ timeRange }) => (
  <>
    <DomainCostSummary area="Observability data" include={includeObservability} />
    <GrailOnly what="Ingestion volumes and top contributors">
    <CollapsibleSection title="Ingestion volumes & top contributors" summary="Volume per signal over the billing window and the biggest sources (top contributors scan raw data only when you ask)">
      <ObservabilityDetail timeRange={timeRange} />
    </CollapsibleSection>
    <CollapsibleSection title="Week-over-week ingestion" summary="Ingestion rate, monitored hosts/services and this week vs last week">
      <Overview timeRange={timeRange} embedded />
    </CollapsibleSection>
    </GrailOnly>
  </>
);
