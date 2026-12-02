import React from "react";
import { Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { InformationOverlay } from "@dynatrace/strato-components-preview/overlays";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useCurrency } from "../../context/CurrencyContext";
import { useLang } from "../../context/LanguageContext";
import { fmtDelta } from "../../utils/format";
import { chartColor } from "../../constants/palette";
import type { CostModel } from "../../hooks/useCostModel";
import type { CostSignal } from "../../utils/costSignals";
import { Sparkline } from "./Sparkline";
import { useTenant } from "../../context/TenantContext";
import { TILE_INFO } from "../../constants/tileInfo";
import { periodLabels } from "../../utils/periods";
import { CARD_RADIUS, SEVERITY_STYLE } from "./theme";

interface TileProps {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  accent: string;
  info?: string;
  children?: React.ReactNode;
  loading?: boolean;
}

export const Tile: React.FC<TileProps> = ({ label, value, sub, accent, info, children, loading }) => (
  <div
    className="cc-fade-in"
    style={{
      position: "relative",
      borderRadius: CARD_RADIUS,
      padding: "16px 18px",
      background: Colors.Background.Surface.Default,
      border: `1px solid ${Colors.Border.Neutral.Default}`,
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
      gap: 6,
      minHeight: 118,
    }}
  >
    <span style={{ position: "absolute", inset: "0 auto 0 0", width: 4, background: accent }} />
    <Flex alignItems="center" gap={6}>
      <Text textStyle="small-emphasized" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.05em" }}>
        {label}
      </Text>
      {info && (
        <InformationOverlay>
          <InformationOverlay.Content>{info}</InformationOverlay.Content>
        </InformationOverlay>
      )}
    </Flex>
    <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1, color: Colors.Text.Neutral.Default }}>
      {loading ? <span className="cc-pulse" style={{ color: Colors.Text.Neutral.Subdued }}>…</span> : value}
    </div>
    {sub && <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{sub}</Text>}
    {children}
  </div>
);

interface CostHeroProps {
  model: CostModel;
  signals: CostSignal[];
  onShowSignals: () => void;
}

/** Four consolidated numbers — the whole bill at a glance. */
export const CostHero: React.FC<CostHeroProps> = ({ model, signals, onShowSignals }) => {
  const { money } = useCurrency();
  const { t } = useLang();
  const loading = model.isLoading;
  const tenant = useTenant();
  const P = periodLabels(model.periodFrom);
  const period = model.aligned ? `billing period · ${P.period}` : model.isLoading ? "billing period" : `last 30 days · ${P.last30}`;
  const top = model.rows[0];
  const deltaColor =
    model.deltaPct === null ? Colors.Text.Neutral.Subdued
    : model.deltaPct > 0.5 ? Colors.Text.Warning.Default
    : model.deltaPct < -0.5 ? Colors.Text.Success.Default
    : Colors.Text.Neutral.Subdued;
  const crit = signals.filter((s) => s.severity === "critical").length;
  const warn = signals.filter((s) => s.severity === "warning").length;
  const alertAccent = crit ? SEVERITY_STYLE.critical.border : warn ? SEVERITY_STYLE.warning.border : SEVERITY_STYLE.positive.border;

  return (
    <Grid gridTemplateColumns="repeat(auto-fit, minmax(230px, 1fr))" gap={16}>
      <Tile
        label={tenant.scope === "account" ? "Account spend" : "Tenant spend"}
        accent={Colors.Border.Primary.Accent}
        loading={loading}
        value={money(model.total)}
        info={tenant.scope === "account" ? TILE_INFO.accountSpend : TILE_INFO.spend}
        sub={`${tenant.tenantName} · ${period}`}
      >
        <Sparkline values={model.totalSeries.map((p) => p.cost)} color={Colors.Border.Primary.Accent} width={220} height={30} />
      </Tile>

      <Tile
        label="Last 30 days vs previous 30"
        accent={deltaColor}
        loading={loading}
        value={<span style={{ color: deltaColor }}>{fmtDelta(model.deltaPct)}</span>}
        info={TILE_INFO.trend}
        sub={
          model.cost30 !== null && model.prev30 !== null
            ? <>{`Now ${money(model.cost30)} · ${P.last30}`}<br />{`Before ${money(model.prev30)} · ${P.prev30}`}</>
            : "—"
        }
      />

      <Tile
        label={t("cockpit.kpi.forecast")}
        accent={chartColor(3)}
        loading={loading}
        value={model.monthly !== null ? money(model.monthly) : "—"}
        info={TILE_INFO.forecast}
        sub={<>{`Pace of ${P.last30}`}<br />{model.runRate30 !== null ? `Last 7 days (${P.week}): ${money(model.runRate30)}/month` : ""}</>}
      />

      <Tile
        label={t("cockpit.kpi.top")}
        accent={chartColor(0)}
        loading={loading}
        value={top ? `${top.share.toFixed(0)}%` : "—"}
        info={TILE_INFO.top}
        sub={top ? <>{top.capability}<br />{`${money(top.cost)} · ${P.period}`}</> : undefined}
      />

      <div
        role="button"
        tabIndex={0}
        className="cc-clickable"
        onClick={onShowSignals}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onShowSignals(); }}
        style={{ borderRadius: CARD_RADIUS, display: "flex" }}
      >
        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <Tile
            label={t("cockpit.kpi.signals")}
            info={TILE_INFO.signals}
            accent={alertAccent}
            loading={loading}
            value={
              <Flex gap={12} alignItems="baseline">
                <span style={{ color: SEVERITY_STYLE.critical.fg }}>{crit}</span>
                <span style={{ fontSize: 14, color: Colors.Text.Neutral.Subdued }}>{t("cockpit.kpi.signals.crit")}</span>
                <span style={{ color: SEVERITY_STYLE.warning.fg }}>{warn}</span>
                <span style={{ fontSize: 14, color: Colors.Text.Neutral.Subdued }}>{t("cockpit.kpi.signals.warn")}</span>
              </Flex>
            }
            sub={t("cockpit.kpi.signals.sub")}
          />
        </div>
      </div>
    </Grid>
  );
};
