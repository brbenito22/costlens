/**
 * Human-readable date ranges for every window the app shows, so each number
 * says exactly which days it covers ("10 Feb → today"). All windows are UTC
 * days — the same boundaries the cost data uses.
 */
const DAY = 86_400_000;

export const fmtDay = (ms: number) =>
  new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export interface PeriodLabels {
  /** Billing period to date, e.g. "10 Feb → today". */
  period: string;
  /** Last 30 complete days, e.g. "2 Nov → 1 Dec" (Account Management's "Last 0-30 days"). */
  last30: string;
  /** The 30 days before, e.g. "3 Oct → 1 Nov". */
  prev30: string;
  /** Last 7 complete days, e.g. "25 Nov → 1 Dec". */
  week: string;
}

export function periodLabels(periodFrom: string | null | undefined): PeriodLabels {
  const today = Math.floor(Date.now() / DAY) * DAY;
  const p = periodFrom ? Date.parse(`${periodFrom.slice(0, 10)}T00:00:00Z`) : NaN;
  return {
    period: isFinite(p) ? `${fmtDay(p)} → today` : `${fmtDay(today - 30 * DAY)} → ${fmtDay(today - DAY)}`,
    last30: `${fmtDay(today - 30 * DAY)} → ${fmtDay(today - DAY)}`,
    prev30: `${fmtDay(today - 60 * DAY)} → ${fmtDay(today - 31 * DAY)}`,
    week: `${fmtDay(today - 7 * DAY)} → ${fmtDay(today - DAY)}`,
  };
}

/** "4 Oct → 2 Dec" from the first and last points of a series. */
export function seriesRange(points: Array<{ timestamp: number }>): string | null {
  if (points.length === 0) return null;
  return `${fmtDay(points[0].timestamp)} → ${fmtDay(points[points.length - 1].timestamp)}`;
}
