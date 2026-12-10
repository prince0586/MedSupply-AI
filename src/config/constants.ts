/**
 * @fileoverview Centralized supply-chain, security, and UI configuration constants
 * plus shared deterministic math utilities.
 */

/** Exponentially Weighted Moving Average smoothing factor for daily consumption burn. */
export const EWMA_ALPHA = 0.3;

/** Minimum slope threshold below which linear trend adjustments are dampened to zero. */
export const TREND_NOISE_FLOOR = 0.005;

/** Forward horizon (days) used when applying dampened linear consumption trend. */
export const TREND_DAMPENING_DAYS = 3;

/** Days of cover threshold at or below which stockout risk is CRITICAL. */
export const CRITICAL_COVER_DAYS = 7;

/** Days of cover threshold at or below which stockout risk is WARNING. */
export const WARNING_COVER_DAYS = 14;

/** Minimum safety stock buffer (in days of local burn) preserved for donor facilities and ROP. */
export const SAFETY_STOCK_DAYS = 7;

/** Target days of cover when computing redistribution transfer quantities for at-risk clinics. */
export const TARGET_RECIPIENT_COVER_DAYS = 14;

/** Default operating cycle horizon (days) added to supplier lead time for target replenishment stock. */
export const OPERATING_CYCLE_DAYS = 21;

/** Number of days projected forward in stockout depletion charts and tables. */
export const PROJECTION_HORIZON_DAYS = 14;

/** Default rolling window (days) for FEFO batch expiry wastage audits. */
export const EXPIRY_ALERT_WINDOW_DAYS = 30;

/** High-severity expiry threshold (days) triggering immediate redistribution recommendation. */
export const HIGH_EXPIRY_URGENCY_DAYS = 21;

/** Maximum allowed demand surge multiplier in the What-If simulator. */
export const MAX_DEMAND_MULTIPLIER = 4.0;

/** Minimum allowed demand surge multiplier in the What-If simulator. */
export const MIN_DEMAND_MULTIPLIER = 0.25;

/** Maximum stock units accepted by inventory validation endpoints. */
export const MAX_INVENTORY_UNITS = 100_000;

/** Default server-side AI decision briefing cache TTL (5 minutes). */
export const DECISION_CACHE_TTL_MS = 5 * 60 * 1000;

/** Shortened cache TTL (1 minute) used when deterministic fallback handles transient upstream errors. */
export const DECISION_FALLBACK_CACHE_TTL_MS = 60_000;

/** Default API sliding-window rate-limit duration (60 seconds). */
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;

/** Default maximum API requests per client IP per rate-limit window. */
export const DEFAULT_RATE_LIMIT_MAX = 120;

/** Maximum distinct client keys tracked in memory by the rate limiter to prevent memory DoS. */
export const MAX_RATE_LIMIT_TRACKED_CLIENTS = 5_000;

/** Debounce interval (ms) for live client-side inventory search filtering. */
export const SEARCH_DEBOUNCE_MS = 250;

/**
 * Rounds a finite numeric value deterministically to the specified decimal precision.
 *
 * @param value - Input number to round.
 * @param decimals - Non-negative number of fractional decimal places.
 * @returns Deterministically rounded number.
 */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
