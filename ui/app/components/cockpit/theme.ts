import Colors from "@dynatrace/strato-design-tokens/colors";
import { chartColor } from "../../constants/palette";
import type { CostDomain, Severity } from "../../utils/costSignals";

/** One stable color per cost domain (Strato categorical palette). */
export const DOMAIN_COLOR: Record<CostDomain, string> = {
  data: chartColor(0),
  infra: chartColor(2),
  dem: chartColor(4),
  platform: chartColor(6),
  other: chartColor(9),
};

export const SEVERITY_STYLE: Record<Severity, { fg: string; bg: string; border: string; glyph: string }> = {
  critical: {
    fg: Colors.Text.Critical.Default,
    bg: Colors.Background.Container.Critical.Default,
    border: Colors.Border.Critical.Default,
    glyph: "▲▲",
  },
  warning: {
    fg: Colors.Text.Warning.Default,
    bg: Colors.Background.Container.Warning.Default,
    border: Colors.Border.Warning.Default,
    glyph: "▲",
  },
  info: {
    fg: Colors.Text.Primary.Default,
    bg: Colors.Background.Container.Primary.Default,
    border: Colors.Border.Primary.Default,
    glyph: "●",
  },
  positive: {
    fg: Colors.Text.Success.Default,
    bg: Colors.Background.Container.Success.Default,
    border: Colors.Border.Success.Default,
    glyph: "▼",
  },
};

/** Shared rounded card look used across the cockpit. */
export const CARD_RADIUS = 16;
