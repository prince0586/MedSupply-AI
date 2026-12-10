/**
 * @fileoverview Unit tests for Module 4 (Intelligent Procurement Planning).
 * Verifies exact Reorder Point (ROP = dailyDemand * leadTime + safetyStock) and urgency tiers.
 */

import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_REFERENCE_DATE,
  SEED_FACILITIES,
  SEED_MEDICINES,
  createSeedInventory,
} from '../src/data/seedData.ts';
import { forecastAllInventory } from '../src/services/forecastingService.ts';
import {
  calculateReorderPoint,
  generateProcurementPlan,
} from '../src/services/procurementService.ts';

describe('Intelligent Procurement Planning (Module 4)', () => {
  it('computes exact Reorder Point: ROP = dailyDemand * leadTime + safetyStock', () => {
    const { safetyStock, reorderPoint } = calculateReorderPoint(1.25, 10, 7);
    // safetyStock = ceil(1.25 * 7) = 9
    // ROP = ceil(1.25 * 10 + 9) = ceil(21.5) = 22
    expect(safetyStock).toBe(9);
    expect(reorderPoint).toBe(22);
  });

  it('raises IMMEDIATE_EXPEDITE lead-time breach alert for Facility A Medicine X (4d cover <= 10d lead time)', () => {
    const records = createSeedInventory(BENCHMARK_REFERENCE_DATE);
    const forecasts = forecastAllInventory(
      records,
      SEED_FACILITIES,
      SEED_MEDICINES,
      BENCHMARK_REFERENCE_DATE,
    );
    const plan = generateProcurementPlan(forecasts, SEED_MEDICINES);

    const facAMedX = plan.find((p) => p.recordId === 'FAC_A__MED_X');
    expect(facAMedX).toBeDefined();
    expect(facAMedX?.leadTimeDays).toBe(10);
    expect(facAMedX?.reorderPoint).toBe(22);
    expect(facAMedX?.urgency).toBe('IMMEDIATE_EXPEDITE');
    expect(facAMedX?.netOrderQuantity).toBeGreaterThan(0);

    // Facility B Medicine X has 100 units (well above ROP) -> MONITOR & 0 net order
    const facBMedX = plan.find((p) => p.recordId === 'FAC_B__MED_X');
    expect(facBMedX?.urgency).toBe('MONITOR');
    expect(facBMedX?.netOrderQuantity).toBe(0);
  });
});
