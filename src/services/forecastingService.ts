/**
 * @fileoverview Pure deterministic Predictive Stockout Intelligence engine.
 * Computes EWMA + dampened linear trend burn rates, exact Days of Cover,
 * predicted stockout dates, risk tiers, and 14-day depletion projections in O(N log N).
 */

import { addDaysIso } from '../data/seedData.ts';
import type {
  DepletionPoint,
  Facility,
  FacilityInventoryRecord,
  Medicine,
  RiskTier,
  StockoutForecast,
} from '../types/supplyChain.ts';

const EWMA_ALPHA = 0.3;
const SAFETY_STOCK_DAYS = 7;
const PROJECTION_HORIZON_DAYS = 14;

/**
 * Classifies a facility-medicine pair by exact Days of Cover thresholds.
 * - CRITICAL: <= 7 days
 * - WARNING: 8–14 days (> 7 and <= 14)
 * - HEALTHY: > 14 days
 */
export function classifyRiskTier(daysOfCover: number): RiskTier {
  if (daysOfCover <= 7) {
    return 'CRITICAL';
  }
  if (daysOfCover <= 14) {
    return 'WARNING';
  }
  return 'HEALTHY';
}

/**
 * Calculates the simple arithmetic mean, EWMA burn rate, and OLS linear trend slope
 * across a chronological series of daily consumption quantities.
 */
export function computeBurnMetrics(dailyUnits: readonly number[]): {
  avgDailyBurn: number;
  ewmaBurnRate: number;
  trendPerDay: number;
  projectedDailyBurn: number;
} {
  if (dailyUnits.length === 0) {
    return {
      avgDailyBurn: 0,
      ewmaBurnRate: 0,
      trendPerDay: 0,
      projectedDailyBurn: 0,
    };
  }

  let sum = 0;
  let ewma = dailyUnits[0];
  for (let i = 0; i < dailyUnits.length; i++) {
    const val = Math.max(0, dailyUnits[i]);
    sum += val;
    if (i > 0) {
      ewma = EWMA_ALPHA * val + (1 - EWMA_ALPHA) * ewma;
    }
  }
  const avgDailyBurn = sum / dailyUnits.length;

  // Ordinary least squares slope over time index 0..n-1
  const n = dailyUnits.length;
  let trendPerDay = 0;
  if (n > 1) {
    const meanX = (n - 1) / 2;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      const dx = i - meanX;
      num += dx * (Math.max(0, dailyUnits[i]) - avgDailyBurn);
      den += dx * dx;
    }
    trendPerDay = den > 0 ? num / den : 0;
  }

  // Dampened 3-day trend adjustment (only applied when trend magnitude is meaningful)
  const dampenedTrend = Math.abs(trendPerDay) < 0.005 ? 0 : trendPerDay * 3;
  const projectedDailyBurn = Math.max(0, ewma + dampenedTrend);

  return {
    avgDailyBurn: roundTo(avgDailyBurn, 3),
    ewmaBurnRate: roundTo(ewma, 3),
    trendPerDay: roundTo(trendPerDay, 4),
    projectedDailyBurn: roundTo(projectedDailyBurn, 3),
  };
}

/**
 * Computes total on-hand units across all active batches for an inventory record.
 */
export function sumInventoryUnits(record: FacilityInventoryRecord): number {
  return record.batches.reduce((acc, batch) => acc + Math.max(0, batch.quantity), 0);
}

/**
 * Generates a 14-day projected depletion curve for charting and data-table export.
 */
export function buildDepletionSeries(
  currentStock: number,
  dailyBurn: number,
  referenceDate: string,
): DepletionPoint[] {
  const safetyThreshold = roundTo(dailyBurn * SAFETY_STOCK_DAYS, 2);
  const series: DepletionPoint[] = [];

  for (let day = 0; day <= PROJECTION_HORIZON_DAYS; day++) {
    const projectedStock = Math.max(0, roundTo(currentStock - dailyBurn * day, 2));
    series.push({
      day,
      date: addDaysIso(referenceDate, day),
      projectedStock,
      safetyThreshold,
    });
  }
  return series;
}

/**
 * Runs predictive stockout forecasting for a single facility-medicine record.
 */
export function forecastInventoryRecord(
  record: FacilityInventoryRecord,
  facility: Facility,
  medicine: Medicine,
  referenceDate: string,
  demandMultiplier: number = 1,
): StockoutForecast {
  const safeMultiplier = Math.max(0.25, Math.min(5, demandMultiplier));
  const currentStock = roundTo(sumInventoryUnits(record), 2);
  const historyUnits = record.consumptionHistory.map((entry) => entry.units);
  const metrics = computeBurnMetrics(historyUnits);

  const adjustedBurn = roundTo(metrics.projectedDailyBurn * safeMultiplier, 3);
  const daysOfCover =
    adjustedBurn > 0 ? roundTo(currentStock / adjustedBurn, 2) : 999;

  const predictedStockoutDate =
    adjustedBurn > 0 && daysOfCover < 365
      ? addDaysIso(referenceDate, Math.ceil(daysOfCover))
      : null;

  const riskTier = classifyRiskTier(daysOfCover);
  const depletionSeries = buildDepletionSeries(currentStock, adjustedBurn, referenceDate);

  return {
    recordId: record.id,
    facilityId: facility.id,
    facilityName: facility.name,
    medicineId: medicine.id,
    medicineName: medicine.name,
    medicineCode: medicine.code,
    unit: medicine.unit,
    currentStock,
    avgDailyBurn: roundTo(metrics.avgDailyBurn * safeMultiplier, 3),
    ewmaBurnRate: roundTo(metrics.ewmaBurnRate * safeMultiplier, 3),
    trendPerDay: metrics.trendPerDay,
    projectedDailyBurn: adjustedBurn,
    daysOfCover,
    predictedStockoutDate,
    riskTier,
    depletionSeries,
  };
}

/**
 * Forecasts all facility-medicine inventory records and sorts by lowest Days of Cover first.
 * Time Complexity: O(N log N) where N is the number of facility-medicine records.
 */
export function forecastAllInventory(
  records: readonly FacilityInventoryRecord[],
  facilities: readonly Facility[],
  medicines: readonly Medicine[],
  referenceDate: string,
  demandMultiplier: number = 1,
): StockoutForecast[] {
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  const forecasts: StockoutForecast[] = [];
  for (const record of records) {
    const facility = facilityMap.get(record.facilityId);
    const medicine = medicineMap.get(record.medicineId);
    if (!facility || !medicine) {
      continue;
    }
    forecasts.push(
      forecastInventoryRecord(record, facility, medicine, referenceDate, demandMultiplier),
    );
  }

  return forecasts.sort((a, b) => {
    if (a.daysOfCover !== b.daysOfCover) {
      return a.daysOfCover - b.daysOfCover;
    }
    return a.recordId.localeCompare(b.recordId);
  });
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
