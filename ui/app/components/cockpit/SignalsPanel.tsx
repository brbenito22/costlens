import React, { useState } from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useLang } from "../../context/LanguageContext";
import type { CostSignal, Severity } from "../../utils/costSignals";
import { CARD_RADIUS, SEVERITY_STYLE } from "./theme";

interface SignalsPanelProps {
  signals: CostSignal[];
  isLoading: boolean;
  onOpenCapability: (capability: string) => void;
}

const FILTERS: Array<Severity | "all"> = ["all", "critical", "warning", "info", "positive"];
const COLLAPSED = 4;

/** Automatic findings: what changed in the bill and where to look first. */
export const SignalsPanel = React.forwardRef<HTMLDivElement, SignalsPanelProps>(({ signals, isLoading, onOpenCapability }, ref) => {
  const { t } = useLang();
  const [filter, setFilter] = useState<Severity | "all">("all");
  const [expanded, setExpanded] = useState(false);
  const list = filter === "all" ? signals : signals.filter((s) => s.severity === filter);
  const visible = expanded ? list : list.slice(0, COLLAPSED);

  return (
    <div ref={ref} style={{ display: "flex", flexDirection: "column", gap: 12, scrollMarginTop: 16 }}>
      <Flex justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={8}>
        <Flex flexDirection="column" gap={2}>
          <Heading level={4} style={{ margin: 0 }}>{t("cockpit.signals.title")}</Heading>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{t("cockpit.signals.subtitle")}</Text>
        </Flex>
        <Flex gap={6} flexWrap="wrap">
          {FILTERS.map((f) => {
            const count = f === "all" ? signals.length : signals.filter((s) => s.severity === f).length;
            const active = f === filter;
            const st = f === "all" ? null : SEVERITY_STYLE[f];
            return (
              <button
                key={f}
                type="button"
                onClick={() => { setFilter(f); setExpanded(false); }}
                style={{
                  border: `1px solid ${active ? (st?.border ?? Colors.Border.Primary.Accent) : Colors.Border.Neutral.Default}`,
                  background: active ? (st?.bg ?? Colors.Background.Container.Primary.Default) : "transparent",
                  color: st?.fg ?? Colors.Text.Neutral.Default,
                  borderRadius: 999,
                  padding: "4px 12px",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "all .12s ease",
                }}
              >
                {t(`cockpit.sev.${f}` as const)} · {count}
              </button>
            );
          })}
        </Flex>
      </Flex>

      {isLoading ? (
        <Text className="cc-pulse" style={{ color: Colors.Text.Neutral.Subdued }}>{t("cockpit.loading")}</Text>
      ) : list.length === 0 ? (
        <div style={{ borderRadius: CARD_RADIUS, padding: 16, background: SEVERITY_STYLE.positive.bg, color: SEVERITY_STYLE.positive.fg }}>
          <Text textStyle="base-emphasized">{t("cockpit.signals.none")}</Text>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 10 }}>
          {visible.map((s) => {
            const st = SEVERITY_STYLE[s.severity];
            const clickable = Boolean(s.capability);
            return (
              <div
                key={s.id}
                className={`cc-fade-in ${clickable ? "cc-clickable" : ""}`}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={() => s.capability && onOpenCapability(s.capability)}
                onKeyDown={(e) => { if (s.capability && (e.key === "Enter" || e.key === " ")) onOpenCapability(s.capability); }}
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "flex-start",
                  borderRadius: 14,
                  padding: "12px 14px",
                  background: st.bg,
                  border: `1px solid ${st.border}`,
                }}
              >
                <span
                  className={s.severity === "critical" ? "cc-pulse" : undefined}
                  style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 999, display: "grid", placeItems: "center", background: st.border, color: "#fff", fontSize: 11, fontWeight: 700 }}
                >
                  {st.glyph}
                </span>
                <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
                  <Text textStyle="base-emphasized" style={{ color: st.fg }}>{t(s.titleKey, s.vars)}</Text>
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Default, lineHeight: 1.45 }}>{t(s.bodyKey, s.vars)}</Text>
                  {clickable && (
                    <Text textStyle="small-emphasized" style={{ color: Colors.Text.Primary.Default, marginTop: 2 }}>
                      {t("cockpit.signals.open")} →
                    </Text>
                  )}
                </Flex>
              </div>
            );
          })}
        </div>
      )}

      {list.length > COLLAPSED && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          style={{ alignSelf: "flex-start", background: "none", border: "none", color: Colors.Text.Primary.Default, fontWeight: 600, cursor: "pointer", padding: 0 }}
        >
          {expanded ? t("cockpit.showLess") : t("cockpit.showAll", { n: list.length })}
        </button>
      )}
    </div>
  );
});

