/**
 * @fileoverview Pure Intelligent Procurement Planning engine.
 * Computes Reorder Point (ROP = dailyDemand * leadTime + safetyStock),
 * lead-time urgency alerts, and net order quantities.
 */

import { OPERATING_CYCLE_DAYS, SAFETY_STOCK_DAYS, roundTo } from '../config/constants.ts';
import type {
  Medicine,
  ProcurementRecommendation,
  ProcurementUrgency,
  StockoutForecast,
} from '../types/supplyChain.ts';

/**
 * Calculates exact Reorder Point: ROP = dailyDemand * leadTime + safetyStock.
 */
export function calculateReorderPoint(
  dailyDemand: number,
  leadTimeDays: number,
  safetyStockDays: number = SAFETY_STOCK_DAYS,
): { safetyStock: number; reorderPoint: number } {
  const safeDemand = Math.max(0, dailyDemand);
  const safeLeadTime = Math.max(1, leadTimeDays);
  const safetyStock = Math.ceil(safeDemand * safetyStockDays);
  const reorderPoint = Math.ceil(safeDemand * safeLeadTime + safetyStock);
  return { safetyStock, reorderPoint };
}

/**
 * Generates prioritized procurement recommendations across all tracked facility-medicine pairs.
 * Time Complexity: O(N log N).
 */
export function generateProcurementPlan(
  forecasts: readonly StockoutForecast[],
  medicines: readonly Medicine[],
): ProcurementRecommendation[] {
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));
  const recommendations: ProcurementRecommendation[] = [];

  for (const forecast of forecasts) {
    const medicine = medicineMap.get(forecast.medicineId);
    if (!medicine) continue;

    const leadTimeDays = medicine.supplierLeadTimeDays;
    const { safetyStock, reorderPoint } = calculateReorderPoint(
      forecast.projectedDailyBurn,
      leadTimeDays,
    );

    const targetStock = Math.ceil(
      forecast.projectedDailyBurn * (leadTimeDays + OPERATING_CYCLE_DAYS),
    );
    const netOrderQuantity =
      forecast.currentStock <= reorderPoint
        ? Math.max(0, Math.ceil(targetStock - forecast.currentStock))
        : 0;

    let urgency: ProcurementUrgency = 'MONITOR';
    let alertMessage = `Stock exceeds Reorder Point (${reorderPoint} ${medicine.unit}). Routine replenishment cycle.`;

    if (forecast.daysOfCover <= leadTimeDays) {
      urgency = 'IMMEDIATE_EXPEDITE';
      alertMessage = `Lead-time breach: ${forecast.daysOfCover}d cover is below ${leadTimeDays}d supplier lead time. Initiate emergency transfer plus expedited PO for ${netOrderQuantity} ${medicine.unit}.`;
    } else if (forecast.currentStock <= reorderPoint) {
      urgency = 'ORDER_NOW';
      alertMessage = `Below Reorder Point (${forecast.currentStock} <= ${reorderPoint} ${medicine.unit}). Issue standard PO for ${netOrderQuantity} ${medicine.unit}.`;
    }

    recommendations.push({
      recordId: forecast.recordId,
      facilityId: forecast.facilityId,
      facilityName: forecast.facilityName,
      medicineId: forecast.medicineId,
      medicineName: forecast.medicineName,
      medicineCode: forecast.medicineCode,
      currentStock: forecast.currentStock,
      projectedDailyBurn: forecast.projectedDailyBurn,
      leadTimeDays,
      safetyStock,
      reorderPoint,
      netOrderQuantity,
      estimatedCostUsd: roundTo(netOrderQuantity * medicine.unitCostUsd, 2),
      daysOfCover: forecast.daysOfCover,
      urgency,
      alertMessage,
    });
  }

  const urgencyRank: Record<ProcurementUrgency, number> = {
    IMMEDIATE_EXPEDITE: 0,
    ORDER_NOW: 1,
    MONITOR: 2,
  };

  return recommendations.sort((a, b) => {
    if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) {
      return urgencyRank[a.urgency] - urgencyRank[b.urgency];
    }
    return a.daysOfCover - b.daysOfCover;
  });
}
