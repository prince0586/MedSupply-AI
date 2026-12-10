/**
 * @fileoverview Pure FEFO Medicine Expiry Intelligence service.
 * Evaluates batch-level expiry exposure and calculates projected wastage before local consumption.
 */

import type {
  ExpiryAuditItem,
  Facility,
  FacilityInventoryRecord,
  Medicine,
  StockoutForecast,
} from '../types/supplyChain.ts';

const EXPIRY_ALERT_WINDOW_DAYS = 30;

/**
 * Calculates projected wastage for a batch under FEFO consumption:
 * `max(0, batchQty - dailyBurn * daysToExpiry)` adjusted for earlier-expiring batches.
 */
export function calculateBatchProjectedWastage(
  batchQuantity: number,
  dailyBurnRate: number,
  daysToExpiry: number,
  priorUnitsToConsumeFirst: number = 0,
): { projectedConsumptionBeforeExpiry: number; projectedWastage: number } {
  const totalCapacityBeforeExpiry = Math.max(0, dailyBurnRate * Math.max(0, daysToExpiry));
  const remainingCapacityForBatch = Math.max(
    0,
    totalCapacityBeforeExpiry - Math.max(0, priorUnitsToConsumeFirst),
  );
  const projectedConsumptionBeforeExpiry = roundTo(
    Math.min(batchQuantity, remainingCapacityForBatch),
    2,
  );
  const projectedWastage = roundTo(
    Math.max(0, batchQuantity - projectedConsumptionBeforeExpiry),
    2,
  );
  return { projectedConsumptionBeforeExpiry, projectedWastage };
}

/**
 * Audits all medicine batches across facilities using First-Expired, First-Out (FEFO) order.
 * Returns batches expiring within `windowDays` (default 30 days) sorted by projected wastage
 * and urgency in O(B log B) time.
 */
export function auditMedicineExpiry(
  records: readonly FacilityInventoryRecord[],
  forecasts: readonly StockoutForecast[],
  facilities: readonly Facility[],
  medicines: readonly Medicine[],
  windowDays: number = EXPIRY_ALERT_WINDOW_DAYS,
): ExpiryAuditItem[] {
  const forecastMap = new Map(forecasts.map((f) => [f.recordId, f]));
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  const audits: ExpiryAuditItem[] = [];

  for (const record of records) {
    const forecast = forecastMap.get(record.id);
    const facility = facilityMap.get(record.facilityId);
    const medicine = medicineMap.get(record.medicineId);
    if (!forecast || !facility || !medicine) {
      continue;
    }

    // Sort batches in strict FEFO order (earliest expiry first)
    const fefoBatches = [...record.batches]
      .filter((batch) => batch.quantity > 0)
      .sort((a, b) => a.daysToExpiry - b.daysToExpiry);

    let cumulativePriorUnits = 0;

    for (const batch of fefoBatches) {
      const { projectedConsumptionBeforeExpiry, projectedWastage } =
        calculateBatchProjectedWastage(
          batch.quantity,
          forecast.projectedDailyBurn,
          batch.daysToExpiry,
          cumulativePriorUnits,
        );

      cumulativePriorUnits += batch.quantity;

      if (batch.daysToExpiry <= windowDays) {
        const wastageValueUsd = roundTo(projectedWastage * medicine.unitCostUsd, 2);
        let severity: ExpiryAuditItem['severity'] = 'LOW_RISK';
        let recommendedAction = 'Prioritize FEFO dispensing at local pharmacy counter.';

        if (projectedWastage > 0 && batch.daysToExpiry <= 21) {
          severity = 'HIGH_WASTAGE';
          recommendedAction = `Redistribute ${Math.ceil(projectedWastage)} excess ${medicine.unit} immediately to an at-risk facility before expiry in ${batch.daysToExpiry} days.`;
        } else if (projectedWastage > 0) {
          severity = 'MODERATE_RISK';
          recommendedAction = `Schedule transfer of ${Math.ceil(projectedWastage)} surplus ${medicine.unit} within 5 days or switch clinical prescribing to FEFO priority.`;
        }

        audits.push({
          batchId: batch.batchId,
          facilityId: facility.id,
          facilityName: facility.name,
          medicineId: medicine.id,
          medicineName: medicine.name,
          medicineCode: medicine.code,
          quantity: batch.quantity,
          expiryDate: batch.expiryDate,
          daysToExpiry: batch.daysToExpiry,
          dailyBurnRate: forecast.projectedDailyBurn,
          projectedConsumptionBeforeExpiry,
          projectedWastage,
          wastageValueUsd,
          severity,
          recommendedAction,
        });
      }
    }
  }

  return audits.sort((a, b) => {
    if (b.projectedWastage !== a.projectedWastage) {
      return b.projectedWastage - a.projectedWastage;
    }
    return a.daysToExpiry - b.daysToExpiry;
  });
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
