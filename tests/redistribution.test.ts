/**
 * @fileoverview Unit tests for Module 3 (Smart Resource Redistribution).
 * Verifies donor 7-day safety stock preservation, shelf-life validation, and inventory mutations.
 */

import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_REFERENCE_DATE,
  SEED_FACILITIES,
  SEED_MEDICINES,
  TRANSIT_MATRIX,
  createSeedInventory,
} from '../src/data/seedData.ts';
import { forecastAllInventory } from '../src/services/forecastingService.ts';
import {
  DONOR_SAFETY_DAYS,
  applyApprovedTransfer,
  generateTransferProposals,
} from '../src/services/redistributionService.ts';

describe('Smart Resource Redistribution (Module 3)', () => {
  it('proposes transferring expiring Medicine X batch EPI-B1 from Facility B to Facility A', () => {
    const records = createSeedInventory(BENCHMARK_REFERENCE_DATE);
    const forecasts = forecastAllInventory(
      records,
      SEED_FACILITIES,
      SEED_MEDICINES,
      BENCHMARK_REFERENCE_DATE,
    );

    const proposals = generateTransferProposals(records, forecasts, TRANSIT_MATRIX);
    const medXTransfer = proposals.find(
      (p) =>
        p.medicineId === 'MED_X' &&
        p.fromFacilityId === 'FAC_B' &&
        p.toFacilityId === 'FAC_A',
    );

    expect(medXTransfer).toBeDefined();
    expect(medXTransfer?.batchId).toBe('EPI-B1');
    expect(medXTransfer?.quantity).toBeGreaterThan(0);
    expect(medXTransfer?.recipientDaysOfCoverBefore).toBe(4);
    expect(medXTransfer?.recipientDaysOfCoverAfter).toBeGreaterThan(10);
    expect(medXTransfer?.wastagePreventedUnits).toBeGreaterThan(0);
    expect(medXTransfer?.status).toBe('Pending');
  });

  it('strictly preserves donor safety stock >= 7 days and batch shelf-life > transit + consumptionWindow', () => {
    const records = createSeedInventory(BENCHMARK_REFERENCE_DATE);
    const forecasts = forecastAllInventory(
      records,
      SEED_FACILITIES,
      SEED_MEDICINES,
      BENCHMARK_REFERENCE_DATE,
      1.8, // Surge test
    );

    const proposals = generateTransferProposals(records, forecasts, TRANSIT_MATRIX);
    expect(proposals.length).toBeGreaterThan(0);

    for (const p of proposals) {
      expect(p.donorSafetyDaysRemaining).toBeGreaterThanOrEqual(DONOR_SAFETY_DAYS);
      expect(p.batchDaysToExpiry).toBeGreaterThan(
        p.transitDays + p.consumptionWindowDays,
      );
      expect(p.quantity).toBeGreaterThan(0);
    }
  });

  it('atomically updates donor and recipient stock when a transfer proposal is approved', () => {
    const records = createSeedInventory(BENCHMARK_REFERENCE_DATE);
    const forecasts = forecastAllInventory(
      records,
      SEED_FACILITIES,
      SEED_MEDICINES,
      BENCHMARK_REFERENCE_DATE,
    );
    const proposals = generateTransferProposals(records, forecasts, TRANSIT_MATRIX);
    const medXTransfer = proposals.find(
      (p) => p.medicineId === 'MED_X' && p.toFacilityId === 'FAC_A',
    );
    expect(medXTransfer).toBeDefined();
    if (!medXTransfer) return;

    const updatedRecords = applyApprovedTransfer(records, medXTransfer);
    const updatedForecasts = forecastAllInventory(
      updatedRecords,
      SEED_FACILITIES,
      SEED_MEDICINES,
      BENCHMARK_REFERENCE_DATE,
    );

    const facAAfter = updatedForecasts.find((f) => f.recordId === 'FAC_A__MED_X');
    const facBAfter = updatedForecasts.find((f) => f.recordId === 'FAC_B__MED_X');

    expect(facAAfter?.currentStock).toBe(5 + medXTransfer.quantity);
    expect(facAAfter?.daysOfCover).toBeGreaterThan(7);
    expect(facBAfter?.currentStock).toBe(100 - medXTransfer.quantity);
    expect(facBAfter?.daysOfCover).toBeGreaterThanOrEqual(DONOR_SAFETY_DAYS);
  });
});
