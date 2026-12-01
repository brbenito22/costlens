import React, { useMemo, useState } from "react";
import { Sheet } from "@dynatrace/strato-components-preview/overlays";
import { DataTable } from "@dynatrace/strato-components-preview/tables";
import { TextInput } from "@dynatrace/strato-components-preview/forms";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useCloudServiceDetail } from "../hooks/useCloudServiceDetail";
import { useCurrency } from "../context/CurrencyContext";
import { useLang } from "../context/LanguageContext";
import { Tile } from "../components/cockpit/CostHero";
import { CollapsibleSection } from "../components/CollapsibleSection";
import type { TimeRangeOption } from "../types";

interface CloudServiceSheetProps {
  /** Selected service key (matches a `CLOUD_SERVICES` entry). `null` closes the sheet. */
  serviceKey: string | null;
  onDismiss: () => void;
  /** Billing window used to compute per-host cost for host-backed services. */
  timeRange: TimeRangeOption;
}

const MANAGED_COLUMNS = [
  { header: "Name", accessor: "name" },
  { header: "Entity ID", accessor: "id" },
];
const HOST_COLUMNS = [
  { header: "Host name", accessor: "name" },
  { header: "Entity ID", accessor: "id" },
  { header: "Capabilities", accessor: "caps" },
  { header: "Cost (window)", accessor: "cost_fmt" },
];

/** Brand-neutral accent per provider (just enough to tell them apart). */
const PROVIDER_ACCENT: Record<string, string> = {
  AWS: "#FF9900",
  Azure: "#3B9CFF",
  GCP: "#34A853",
};
const TOP_N = 10;

type Detail = ReturnType<typeof useCloudServiceDetail>;

const CloudHero: React.FC<{ d: Detail; provider: string; accent: string }> = ({ d, provider, accent }) => {
  const { t } = useLang();
  const { money } = useCurrency();
  return (
    <div
      className="cc-fade-in"
      style={{
        borderRadius: 20,
        padding: "20px 24px",
        border: `1px solid ${Colors.Border.Neutral.Default}`,
        background: `linear-gradient(120deg, ${accent}30 0%, transparent 55%), ${Colors.Background.Surface.Default}`,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <Flex alignItems="center" gap={8} flexWrap="wrap">
        <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.08em", color: accent }}>{provider}</span>
        <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "2px 10px", background: Colors.Background.Container.Neutral.Default, color: Colors.Text.Neutral.Default }}>
          {d.isHostBacked ? "Host-backed · billed per host" : "Managed service · billed via metrics"}
        </span>
      </Flex>
      <Flex alignItems="baseline" gap={16} flexWrap="wrap">
        <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>{d.isLoading ? "…" : d.totalRows}</span>
        <Text textStyle="base" style={{ color: Colors.Text.Neutral.Subdued }}>
          {d.totalRows === 1 ? t("cloud.sheet.entityOne") : t("cloud.sheet.entityMany")}
        </Text>
        {d.isHostBacked && !d.isLoading && <span style={{ fontSize: 28, fontWeight: 700, marginLeft: "auto" }}>{money(d.totalCost)}</span>}
      </Flex>
      <Text textStyle="small" style={{ color: Colors.Text.Neutral.Default, lineHeight: 1.5 }}>
        {t(d.isHostBacked ? "cloud.sheet.noteHostBacked" : "cloud.sheet.noteManaged")}
      </Text>
    </div>
  );
};

const HostBars: React.FC<{ hosts: Detail["hostRows"]; accent: string; query: string }> = ({ hosts, accent, query }) => {
  const max = hosts[0]?.cost || 1;
  return (
    <Flex flexDirection="column" gap={8}>
      {hosts.slice(0, TOP_N).map((h) => (
        <div key={h.id} className="cc-row" style={{ display: "grid", gridTemplateColumns: "minmax(140px, 1.2fr) minmax(120px, 2fr) 110px", gap: 12, alignItems: "center", padding: "6px 8px", borderRadius: 10 }}>
          <Flex flexDirection="column" gap={0} style={{ minWidth: 0 }}>
            <Text textStyle="small-emphasized" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{h.name}</Text>
            <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{h.caps}</Text>
          </Flex>
          <div style={{ height: 10, borderRadius: 999, background: Colors.Background.Container.Neutral.Default, overflow: "hidden" }}>
            <div className="cc-grow-x" style={{ height: "100%", width: `${Math.max(2, (h.cost / max) * 100)}%`, background: accent, borderRadius: 999 }} />
          </div>
          <Text textStyle="small-emphasized" style={{ textAlign: "right" }}>{h.cost_fmt}</Text>
        </div>
      ))}
      {hosts.length > TOP_N && <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>+{hosts.length - TOP_N} more in the full table below</Text>}
      {hosts.length === 0 && <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>No host matches “{query}”.</Text>}
    </Flex>
  );
};

const ManagedChips: React.FC<{ rows: Detail["managedRows"]; accent: string; query: string }> = ({ rows, accent, query }) => (
  <Flex gap={8} flexWrap="wrap">
    {rows.slice(0, 60).map((m) => (
      <span key={m.id} title={m.id} style={{ fontSize: 12, borderRadius: 999, padding: "4px 12px", border: `1px solid ${Colors.Border.Neutral.Default}`, background: Colors.Background.Container.Neutral.Subdued }}>
        <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: 999, background: accent, marginRight: 6 }} />
        {m.name}
      </span>
    ))}
    {rows.length > 60 && <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>+{rows.length - 60} more in the full table below</Text>}
    {rows.length === 0 && <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>Nothing matches “{query}”.</Text>}
  </Flex>
);

const HostTiles: React.FC<{ d: Detail; accent: string; top?: string }> = ({ d, accent, top }) => {
  const { t } = useLang();
  const { money } = useCurrency();
  if (!d.isHostBacked || d.isLoading || d.totalRows === 0) return null;
  const avg = d.hostRows.length ? d.totalCost / d.hostRows.length : 0;
  return (
    <Grid gridTemplateColumns="repeat(auto-fit, minmax(200px, 1fr))" gap={12}>
      <Tile label="Hosts" accent={accent} value={d.hostRows.length} sub="running OneAgent on this service" />
      <Tile label={t("cloud.sheet.totalCost")} accent={accent} value={money(d.totalCost)} sub="billing window" />
      <Tile label="Average per host" accent={accent} value={money(avg)} sub={top ? `top: ${top}` : undefined} />
    </Grid>
  );
};

const Notice: React.FC<{ tone: "warning" | "critical"; children: React.ReactNode }> = ({ tone, children }) => (
  <div style={{ borderRadius: 14, padding: "10px 14px", background: tone === "warning" ? Colors.Background.Container.Warning.Default : Colors.Background.Container.Critical.Default, color: tone === "warning" ? Colors.Text.Warning.Default : Colors.Text.Critical.Default }}>
    <Text textStyle="small">{children}</Text>
  </div>
);

const CloudNotices: React.FC<{ d: Detail; empty: boolean }> = ({ d, empty }) => {
  const { t } = useLang();
  return (
    <>
      {d.rateCoverageEmpty && <Notice tone="warning">{t("cloud.sheet.zeroBilling")}</Notice>}
      {d.error && <Notice tone="critical">{t("cloud.sheet.errorLoading")}</Notice>}
      {empty && (
        <div style={{ borderRadius: 16, padding: 24, textAlign: "center", border: `1px dashed ${Colors.Border.Neutral.Default}` }}>
          <Text style={{ color: Colors.Text.Neutral.Subdued }}>{t("cloud.sheet.empty")}</Text>
        </div>
      )}
    </>
  );
};

const FullTable: React.FC<{ d: Detail }> = ({ d }) => (
  <CollapsibleSection title="Full table" summary={`All ${d.totalRows} entities with IDs${d.isHostBacked ? ", capabilities and cost" : ""}`}>
    {d.isHostBacked
      ? <DataTable data={d.hostRows} columns={HOST_COLUMNS} sortable resizable />
      : <DataTable data={d.managedRows} columns={MANAGED_COLUMNS} sortable resizable />}
  </CollapsibleSection>
);

/**
 * Cloud-service drill-down (AWS / Azure / GCP), in the same visual language as
 * the capability detail: a hero with the headline numbers, then the biggest
 * items as bars (host-backed: cost per host; managed: the entity list as
 * chips), search, and the full table on demand. All data and pricing come
 * from useCloudServiceDetail — this component only presents it.
 */
export const CloudServiceSheet: React.FC<CloudServiceSheetProps> = ({ serviceKey, onDismiss, timeRange }) => {
  const { t } = useLang();
  const { money } = useCurrency();
  const d = useCloudServiceDetail(serviceKey, timeRange);
  const [query, setQuery] = useState("");

  const isOpen = Boolean(serviceKey) && Boolean(d.meta);
  const provider = d.meta?.provider ?? "";
  const accent = PROVIDER_ACCENT[provider] ?? Colors.Border.Primary.Accent;

  const q = query.trim().toLowerCase();
  const hosts = useMemo(
    () => [...d.hostRows].sort((a, b) => b.cost - a.cost).filter((h) => !q || h.name.toLowerCase().includes(q) || h.id.toLowerCase().includes(q)),
    [d.hostRows, q],
  );
  const managed = useMemo(
    () => d.managedRows.filter((m) => !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)),
    [d.managedRows, q],
  );

  const empty = !d.isLoading && !d.error && d.totalRows === 0;

  return (
    <Sheet
      show={isOpen}
      onDismiss={() => { setQuery(""); onDismiss(); }}
      title={d.meta ? `${provider} · ${d.meta.label}` : ""}
      actions={<Button variant="default" onClick={() => { setQuery(""); onDismiss(); }}>{t("cloud.sheet.close")}</Button>}
    >
      {isOpen && d.meta && (
        <Flex flexDirection="column" gap={20} padding={16} style={{ maxWidth: 1280, margin: "0 auto", width: "100%" }}>
          <CloudHero d={d} provider={provider} accent={accent} />

          <HostTiles d={d} accent={accent} top={hosts[0]?.name} />

          <CloudNotices d={d} empty={empty} />

          {!empty && !d.error && (
            <div style={{ borderRadius: 16, border: `1px solid ${Colors.Border.Neutral.Default}`, background: Colors.Background.Surface.Default, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
              <Flex justifyContent="space-between" alignItems="center" gap={12} flexWrap="wrap">
                <Text textStyle="base-emphasized">{d.isHostBacked ? `Top hosts by cost` : t("cloud.sheet.entities")}</Text>
                <div style={{ width: 260 }}>
                  <TextInput value={query} onChange={(v: string) => setQuery(v)} placeholder="Search name or ID…" />
                </div>
              </Flex>

              {d.isLoading && <Text className="cc-pulse" style={{ color: Colors.Text.Neutral.Subdued }}>Loading…</Text>}

              {!d.isLoading && d.isHostBacked && <HostBars hosts={hosts} accent={accent} query={query} />}

              {!d.isLoading && !d.isHostBacked && <ManagedChips rows={managed} accent={accent} query={query} />}
            </div>
          )}

          {!empty && !d.error && !d.isLoading && <FullTable d={d} />}
        </Flex>
      )}
    </Sheet>
  );
};
