import React, { useState } from "react";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { ErrorBoundary } from "./ErrorBoundary";

interface CollapsibleSectionProps {
  title: string;
  /** One-line hint of what is inside, shown while collapsed. */
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/**
 * Rounded, click-to-expand block for operational detail.
 *
 * LAZY: children mount only the first time the section is opened, so the DQL
 * queries inside (inventories, entity lists, raw top-offender scans) do not
 * run until someone actually wants that detail — the page opens with the
 * cost summary only, and Grail is not queried for hidden content.
 */
export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({ title, summary, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  const [mounted, setMounted] = useState(defaultOpen);
  const toggle = () => {
    setOpen((v) => !v);
    setMounted(true);
  };

  return (
    <div
      style={{
        borderRadius: 16,
        border: `1px solid ${Colors.Border.Neutral.Default}`,
        background: Colors.Background.Surface.Default,
        overflow: "hidden",
      }}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="cc-row"
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "14px 18px",
          border: "none",
          background: "transparent",
          cursor: "pointer",
          textAlign: "left",
          color: Colors.Text.Neutral.Default,
        }}
      >
        <span
          style={{
            display: "inline-grid",
            placeItems: "center",
            width: 24,
            height: 24,
            borderRadius: 8,
            background: Colors.Background.Container.Neutral.Default,
            transform: open ? "rotate(90deg)" : "none",
            transition: "transform .18s ease",
            fontSize: 12,
            flexShrink: 0,
          }}
        >
          ▶
        </span>
        <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <Text textStyle="base-emphasized">{title}</Text>
          {summary && (
            <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
              {summary}
            </Text>
          )}
        </span>
        <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, color: Colors.Text.Primary.Default, flexShrink: 0 }}>
          {open ? "Hide" : "Show details"}
        </span>
      </button>
      {mounted && (
        <div style={{ display: open ? "block" : "none", padding: "4px 18px 18px", borderTop: `1px solid ${Colors.Border.Neutral.Default}` }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 14 }}><ErrorBoundary label={title}>{children}</ErrorBoundary></div>
        </div>
      )}
    </div>
  );
};
