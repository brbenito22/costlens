import React, { useMemo, useState } from "react";
import { Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { PageHeader } from "../components/PageHeader";
import { CollapsibleSection } from "../components/CollapsibleSection";
import { Tile } from "../components/cockpit/CostHero";
import { useCostAllocation, type AllocTile } from "../hooks/useCostAllocation";
import { useCurrency } from "../context/CurrencyContext";
import { useLang } from "../context/LanguageContext";
import { chartColor } from "../constants/palette";
import { fmtNum as fmtNumShared } from "../utils/format";

// This tab's percentages read best with 1 decimal.
const fmtNum = (v: number, d = 1) => fmtNumShared(v, d);
const TOP_CAPS = 4;

/**
 * One team (cost center / product): total, share of the bill and its top
 * capabilities as mini bars. Clicking expands the full capability list.
 * "unassigned" renders with a neutral accent — it is what still needs tagging.
 */
const TeamTile: React.FC<{ tile: AllocTile; colorIndex: number; grandTotal: number }> = ({ tile, colorIndex, grandTotal }) => {
  const { money } = useCurrency();
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const accent = tile.isUnassigned ? Colors.Border.Neutral.Accent : chartColor(colorIndex);
  const share = grandTotal > 0 ? (tile.totalCost / grandTotal) * 100 : 0;
  const caps = open ? tile.capabilities : tile.capabilities.slice(0, TOP_CAPS);
  const hidden = tile.capabilities.length - TOP_CAPS;
  const maxCap = tile.capabilities[0]?.cost || 1;

  return (
    <div
      className="cc-fade-in"
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: "16px 18px",
        borderRadius: 16,
        overflow: "hidden",
        background: Colors.Background.Surface.Default,
        border: `1px ${tile.isUnassigned ? "dashed" : "solid"} ${Colors.Border.Neutral.Default}`,
      }}
    >
      <span style={{ position: "absolute", inset: "0 auto 0 0", width: 4, background: accent }} />
      <Flex justifyContent="space-between" alignItems="baseline" gap={8}>
        <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.05em" }}>
          {tile.isUnassigned ? t("alloc.unassigned") : tile.key}
        </Text>
        <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Default }}>{fmtNum(share)}%</Text>
      </Flex>
      <Heading level={3} style={{ margin: 0 }}>{money(tile.totalCost)}</Heading>
      <div style={{ height: 8, borderRadius: 999, background: Colors.Background.Container.Neutral.Default, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${Math.min(100, Math.max(2, share))}%`, background: accent, borderRadius: 999 }} />
      </div>

      <Flex flexDirection="column" gap={6} style={{ marginTop: 4 }}>
        {caps.map((c) => (
          <Flex key={c.capability} flexDirection="column" gap={2}>
            <Flex justifyContent="space-between" alignItems="baseline" gap={8}>
              <Text textStyle="small" style={{ color: Colors.Text.Neutral.Default, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {c.capability}
              </Text>
              <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Subdued, flexShrink: 0 }}>{money(c.cost)}</Text>
            </Flex>
            <div style={{ height: 3, borderRadius: 999, background: Colors.Background.Container.Neutral.Default }}>
              <div style={{ height: "100%", width: `${Math.max(2, (c.cost / maxCap) * 100)}%`, background: accent, opacity: 0.6, borderRadius: 999 }} />
            </div>
          </Flex>
        ))}
      </Flex>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{ alignSelf: "flex-start", background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 600, fontSize: 12, color: Colors.Text.Primary.Default }}
        >
          {open ? "Show less" : `+${hidden} more`}
        </button>
      )}
    </div>
  );
};

const pill = (active: boolean): React.CSSProperties => ({
  border: `1px solid ${active ? Colors.Border.Primary.Accent : Colors.Border.Neutral.Default}`,
  background: active ? Colors.Background.Container.Primary.Default : "transparent",
  color: Colors.Text.Neutral.Default,
  borderRadius: 999,
  padding: "6px 14px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  transition: "all .12s ease",
});

export const CostAllocation: React.FC = () => {
  const { t } = useLang();
  const { money } = useCurrency();
  const alloc = useCostAllocation();
  const [axis, setAxis] = useState<"costcenter" | "product">("costcenter");

  const tiles = axis === "costcenter" ? alloc.tilesByCc : alloc.tilesByProduct;
  const assigned = useMemo(() => tiles.filter((tl) => !tl.isUnassigned), [tiles]);
  const allocatedTotal = useMemo(() => assigned.reduce((s, tl) => s + tl.totalCost, 0), [assigned]);
  const unassignedCost = Math.max(0, alloc.totalCost - allocatedTotal);
  const biggest = assigned[0];
  const coverageAccent = alloc.coverage >= 0.8 ? Colors.Border.Success.Default : alloc.coverage >= 0.4 ? Colors.Border.Warning.Default : Colors.Border.Critical.Default;

  const showEmpty = !alloc.isLoading && alloc.status === "unconfigured";

  return (
    <Flex flexDirection="column" gap={24} padding={24} style={{ maxWidth: 1480 }}>
      <PageHeader title={t("alloc.title")} subtitle={t("alloc.subtitle")} />

      {/* Four numbers: coverage, allocated, still unassigned, biggest team */}
      <Grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap={16}>
        <Tile
          label={t("alloc.coverage")}
          accent={coverageAccent}
          loading={alloc.isLoading}
          value={`${fmtNum(alloc.coverage * 100)}%`}
          sub="share of the bill already tagged with a cost center / product"
        />
        <Tile
          label="Allocated"
          accent={Colors.Border.Primary.Accent}
          loading={alloc.isLoading}
          value={money(allocatedTotal)}
          sub={`${assigned.length} ${axis === "costcenter" ? "cost centers" : "products"}`}
        />
        <Tile
          label="Still unassigned"
          accent={Colors.Border.Neutral.Accent}
          loading={alloc.isLoading}
          value={money(unassignedCost)}
          sub="tag these sources to complete the chargeback"
        />
        <Tile
          label={axis === "costcenter" ? "Biggest cost center" : "Biggest product"}
          accent={chartColor(0)}
          loading={alloc.isLoading}
          value={biggest ? money(biggest.totalCost) : "—"}
          sub={biggest?.key}
        />
      </Grid>

      {showEmpty ? (
        <CollapsibleSection title="How to enable cost allocation" summary="No cost center / product tags yet — 2 steps, only future usage is tagged" defaultOpen>
  <div
            style={{
              padding: "20px 24px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
              borderRadius: 16,
              background: Colors.Background.Container.Warning.Default,
              border: `1px solid ${Colors.Border.Warning.Default}`,
            }}
          >
            <Heading level={4} style={{ margin: 0 }}>{t("alloc.empty.title")}</Heading>
            <Text textStyle="base" style={{ color: Colors.Text.Neutral.Default, lineHeight: 1.55 }}>{t("alloc.empty.p1")}</Text>
            <Text textStyle="base-emphasized" style={{ color: Colors.Text.Neutral.Default }}>{t("alloc.empty.p2")}</Text>
            <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8 }}>
              <li><Text textStyle="small">{t("alloc.empty.step1")}</Text></li>
              <li><Text textStyle="small">{t("alloc.empty.step2")}</Text></li>
            </ol>
            <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{t("alloc.empty.note")}</Text>
          </div>
          </CollapsibleSection>
      ) : (
        <>
          <Flex justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={12}>
            <Heading level={4} style={{ margin: 0 }}>
              {axis === "costcenter" ? t("alloc.byCostCenter") : t("alloc.byProduct")}
            </Heading>
            <Flex gap={6}>
              <button type="button" style={pill(axis === "costcenter")} onClick={() => setAxis("costcenter")}>{t("alloc.byCostCenter")}</button>
              <button type="button" style={pill(axis === "product")} onClick={() => setAxis("product")}>{t("alloc.byProduct")}</button>
            </Flex>
          </Flex>

          <Grid gridTemplateColumns="repeat(auto-fill, minmax(280px, 1fr))" gap={16}>
            {(alloc.isLoading ? [] : tiles).map((tile, idx) => (
              <TeamTile key={`${axis}-${tile.key}`} tile={tile} colorIndex={idx} grandTotal={alloc.totalCost} />
            ))}
            {alloc.isLoading && <Text className="cc-pulse">Loading…</Text>}
          </Grid>
        </>
      )}
    </Flex>
  );
};
