import React from "react";

/**
 * App-wide visual polish, injected once at the root:
 *  - rounded corners on every popup (Sheet, Modal, information overlays,
 *    tooltips, menus) — Strato renders these in portals, so a global rule is
 *    the only way to reach them consistently;
 *  - hover lift for clickable cards (`.cc-clickable`);
 *  - flow animation used by the cost-flow diagram (respects reduced motion).
 */
const CSS = `
[data-testid="sheet"] {
  border-radius: 20px 20px 0 0 !important;
  overflow: hidden !important;
  box-shadow: 0 -8px 40px rgba(0,0,0,.18) !important;
}
[data-testid="sheet-backdrop"] { backdrop-filter: blur(2px); }
[role="dialog"]:not([data-testid="sheet"]),
[role="tooltip"],
[role="menu"],
[role="listbox"],
[data-testid*="overlay-content"],
[data-testid*="information-overlay"] {
  border-radius: 14px !important;
}
.cc-clickable {
  transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease;
  cursor: pointer;
}
.cc-clickable:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 28px rgba(0,0,0,.12);
}
.cc-clickable:focus-visible {
  outline: 2px solid var(--dt-colors-border-primary-accent, #474fcf);
  outline-offset: 2px;
}
.cc-row { transition: background-color .12s ease; }
.cc-row:hover { background: var(--dt-colors-background-field-neutral-default-hover, rgba(0,0,0,.04)); }
@keyframes cc-flow { to { stroke-dashoffset: -40; } }
.cc-flow-line { animation: cc-flow 1.6s linear infinite; }
.cc-flow-line.cc-fast { animation-duration: .8s; }
@keyframes cc-pulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
.cc-pulse { animation: cc-pulse 1.6s ease-in-out infinite; }
@keyframes cc-fade-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.cc-fade-in { animation: cc-fade-in .35s ease both; }
@keyframes cc-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.cc-draw { stroke-dasharray: 1; stroke-dashoffset: 0; animation: cc-draw 1.1s cubic-bezier(.4,0,.2,1) both; }
@keyframes cc-area-in { from { opacity: 0; } to { opacity: 1; } }
.cc-area-in { animation: cc-area-in .9s ease .25s both; }
@keyframes cc-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
.cc-grow { transform-box: fill-box; transform-origin: bottom; animation: cc-grow .7s cubic-bezier(.4,0,.2,1) both; }
@keyframes cc-grow-x { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.cc-grow-x { transform-origin: left; animation: cc-grow-x .7s cubic-bezier(.4,0,.2,1) both; }
@media (prefers-reduced-motion: reduce) {
  .cc-draw, .cc-area-in, .cc-grow, .cc-grow-x { animation: none !important; }
  .cc-flow-line, .cc-pulse, .cc-fade-in { animation: none !important; }
  .cc-clickable:hover { transform: none; }
}
`;

export const GlobalStyles: React.FC = () => <style>{CSS}</style>;
