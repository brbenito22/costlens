import React from "react";
import Colors from "@dynatrace/strato-design-tokens/colors";

type Tone = "success" | "warning" | "critical" | "neutral";

const TONES: Record<Tone, { fg: string; bg: string }> = {
  success: { fg: Colors.Text.Success.Default, bg: Colors.Background.Container.Success.Default },
  warning: { fg: Colors.Text.Warning.Default, bg: Colors.Background.Container.Warning.Default },
  critical: { fg: Colors.Text.Critical.Default, bg: Colors.Background.Container.Critical.Default },
  neutral: { fg: Colors.Text.Neutral.Default, bg: Colors.Background.Container.Neutral.Default },
};

/** Small rounded status pill — replaces long explanatory sentences in headers. */
export const StatusChip: React.FC<{ tone?: Tone; title?: string; children: React.ReactNode }> = ({ tone = "neutral", title, children }) => (
  <span
    title={title}
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      alignSelf: "flex-start",
      fontSize: 12,
      fontWeight: 600,
      lineHeight: 1.4,
      borderRadius: 999,
      padding: "4px 12px",
      color: TONES[tone].fg,
      background: TONES[tone].bg,
    }}
  >
    {children}
  </span>
);
