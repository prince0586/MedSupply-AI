/**
 * @fileoverview Unit tests for Module 1 (Predictive Stockout Intelligence)
 * and Module 2 (FEFO Medicine Expiry Intelligence).
 */

import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_REFERENCE_DATE,
  SEED_FACILITIES,
  SEED_MEDICINES,
  createSeedInventory,
} from '../src/data/seedData.ts';
import {
  auditMedicineExpiry,
  calculateBatchProjectedWastage,
} from '../src/services/expiryService.ts';
import {
  classifyRiskTier,
  forecastAllInventory,
} from '../src/services/forecastingService.ts';

describe('Predictive Stockout Intelligence (Module 1)', () => {
  it('predicts exact 4-day stockout for Facility A Medicine X (Epinephrine 1mg: 5 units, 1.25/day burn)', () => {
    const records = createSeedInventory(BENCHMARK_REFERENCE_DATE);
    const forecasts = forecastAllInventory(
      records,
      SEED_FACILITIES,
      SEED_MEDICINES,
      BENCHMARK_REFERENCE_DATE,
      1,
    );

    const facAMedX = forecasts.find((f) => f.recordId === 'FAC_A__MED_X');
    expect(facAMedX).toBeDefined();
    expect(facAMedX?.currentStock).toBe(5);
    expect(facAMedX?.avgDailyBurn).toBe(1.25);
    expect(facAMedX?.projectedDailyBurn).toBe(1.25);
    expect(facAMedX?.daysOfCover).toBe(4);
    expect(facAMedX?.riskTier).toBe('CRITICAL');
    expect(facAMedX?.predictedStockoutDate).toBe('2026-12-13');
    expect(facAMedX?.depletionSeries).toHaveLength(15); // Day 0..14
    expect(facAMedX?.depletionSeries[4].projectedStock).toBe(0);
  });

  it('classifies CRITICAL <= 7d, WARNING 8-14d, and HEALTHY > 14d deterministically', () => {
    expect(classifyRiskTier(4)).toBe('CRITICAL');
    expect(classifyRiskTier(7)).toBe('CRITICAL');
    expect(classifyRiskTier(8)).toBe('WARNING');
    expect(classifyRiskTier(14)).toBe('WARNING');
    expect(classifyRiskTier(14.1)).toBe('HEALTHY');
  });

  it('computes all 18 facility-medicine forecasts well within the 15ms efficiency budget', () => {
    const records = createSeedInventory(BENCHMARK_REFERENCE_DATE);
    const start = performance.now();
    const forecasts = forecastAllInventory(
      records,
      SEED_FACILITIES,
      SEED_MEDICINES,
      BENCHMARK_REFERENCE_DATE,
    );
    const elapsed = performance.now() - start;

    expect(forecasts).toHaveLength(18);
    expect(elapsed).toBeLessThan(15);
  });
});

describe('Medicine Expiry Intelligence (Module 2)', () => {
  it('flags Facility B Medicine X batch EPI-B1 (40 units expiring in 18d) with exact 22 units projected wastage', () => {
    const records = createSeedInventory(BENCHMARK_REFERENCE_DATE);
    const forecasts = forecastAllInventory(
      records,
      SEED_FACILITIES,
      SEED_MEDICINES,
      BENCHMARK_REFERENCE_DATE,
    );
    const audits = auditMedicineExpiry(
      records,
      forecasts,
      SEED_FACILITIES,
      SEED_MEDICINES,
      30,
    );

    const epiB1 = audits.find(
      (a) => a.facilityId === 'FAC_B' && a.batchId === 'EPI-B1',
    );
    expect(epiB1).toBeDefined();
    expect(epiB1?.quantity).toBe(40);
    expect(epiB1?.daysToExpiry).toBe(18);
    expect(epiB1?.projectedConsumptionBeforeExpiry).toBe(18);
    expect(epiB1?.projectedWastage).toBe(22);
    expect(epiB1?.severity).toBe('HIGH_WASTAGE');
  });

  it('enforces max(0, batchQty - dailyBurn * daysToExpiry) floor at zero', () => {
    const result = calculateBatchProjectedWastage(10, 2.5, 10, 0);
    expect(result.projectedConsumptionBeforeExpiry).toBe(10);
    expect(result.projectedWastage).toBe(0);
  });
});
