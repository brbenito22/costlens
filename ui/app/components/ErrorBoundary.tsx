import React from "react";
import Colors from "@dynatrace/strato-design-tokens/colors";

interface State {
  error: Error | null;
}

/**
 * Contains a rendering failure to the section that caused it. Without this,
 * one broken panel unmounts the whole app and the user sees an empty screen.
 * Shows the error message and a retry button instead.
 */
export class ErrorBoundary extends React.Component<{ label?: string; children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Surface it in the console too, for debugging in dev mode.
    console.error(`[CostLens] ${this.props.label ?? "section"} failed:`, error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          borderRadius: 16,
          padding: "14px 18px",
          background: Colors.Background.Container.Critical.Default,
          border: `1px solid ${Colors.Border.Critical.Default}`,
          color: Colors.Text.Critical.Default,
          display: "flex",
          flexDirection: "column",
          gap: 6,
          fontSize: 13,
        }}
      >
        <strong>{this.props.label ?? "This section"} could not be displayed.</strong>
        <code style={{ fontSize: 12, whiteSpace: "pre-wrap", color: Colors.Text.Neutral.Default }}>{error.message}</code>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          style={{ alignSelf: "flex-start", border: "none", background: "none", padding: 0, cursor: "pointer", fontWeight: 600, color: Colors.Text.Primary.Default }}
        >
          Try again
        </button>
      </div>
    );
  }
}
