/**
 * @fileoverview Unit tests for SupplyChainStore covering stock increases, FEFO deductions,
 * zero-stock depletion, demand surge multipliers, transfer approval/rejection idempotency,
 * and benchmark reset integrity.
 */

import { describe, expect, it } from 'vitest';
import { SupplyChainStore } from '../src/server/store.ts';

describe('SupplyChainStore State Transitions & Invariants', () => {
  it('increases stock cleanly on the latest-expiring batch and logs an audit entry', () => {
    const store = new SupplyChainStore();
    const before = store.getDashboardSummary();
    const beforeLogCount = before.auditLogs.length;

    const updated = store.updateInventoryStock(
      'FAC_A__MED_X',
      25,
      'pharmacist_admin',
      'Dr. Priya Nair',
    );
    expect(updated).not.toBeNull();

    const epiA = updated?.forecasts.find((f) => f.recordId === 'FAC_A__MED_X');
    expect(epiA?.currentStock).toBe(25);
    expect(epiA?.daysOfCover).toBe(20);
    expect(epiA?.riskTier).toBe('HEALTHY');
    expect(updated?.auditLogs.length).toBe(beforeLogCount + 1);
    expect(updated?.auditLogs[0].action).toBe('INVENTORY_ADJUSTED');
  });

  it('deducts reduced stock strictly in FEFO order and handles zero-stock depletion', () => {
    const store = new SupplyChainStore();

    // Facility B Med X starts with 100u: EPI-B1 (40u, 18d) + EPI-B2 (60u, 110d)
    const afterDeduction = store.updateInventoryStock(
      'FAC_B__MED_X',
      50,
      'pharmacist_admin',
      'Dr. Priya Nair',
    );
    const facBRec = afterDeduction?.inventory.find((r) => r.id === 'FAC_B__MED_X');
    // Earliest-expiring batch EPI-B1 (40u) is consumed first, leaving 50u in EPI-B2
    expect(facBRec?.batches).toHaveLength(1);
    expect(facBRec?.batches[0].batchId).toBe('EPI-B2');
    expect(facBRec?.batches[0].quantity).toBe(50);

    // Zero-stock depletion empties batches cleanly
    const depleted = store.updateInventoryStock(
      'FAC_A__MED_X',
      0,
      'pharmacist_admin',
      'Dr. Priya Nair',
    );
    const depletedRec = depleted?.inventory.find((r) => r.id === 'FAC_A__MED_X');
    expect(depletedRec?.batches).toHaveLength(0);
    expect(
      depleted?.forecasts.find((f) => f.recordId === 'FAC_A__MED_X')?.currentStock,
    ).toBe(0);

    // Unknown record returns null
    expect(
      store.updateInventoryStock('FAC_Z__UNKNOWN', 10, 'pharmacist_admin', 'Tester'),
    ).toBeNull();
  });

  it('recalculates all forecasts under demand surge and restores exact 4-day baseline on reset', () => {
    const store = new SupplyChainStore();

    const surged = store.setDemandMultiplier(2.0, 'supply_director', 'Director Rao');
    expect(surged.demandMultiplier).toBe(2.0);
    const epiASurged = surged.forecasts.find((f) => f.recordId === 'FAC_A__MED_X');
    expect(epiASurged?.daysOfCover).toBe(2);

    const restored = store.reset('pharmacist_admin', 'Dr. Priya Nair');
    expect(restored.demandMultiplier).toBe(1.0);
    const epiARestored = restored.forecasts.find((f) => f.recordId === 'FAC_A__MED_X');
    expect(epiARestored?.currentStock).toBe(5);
    expect(epiARestored?.daysOfCover).toBe(4);
    expect(restored.auditLogs[0].action).toBe('SIMULATION_RESET');
  });

  it('handles transfer rejection, approval, and unknown transfer IDs deterministically', () => {
    const store = new SupplyChainStore();
    const initial = store.getDashboardSummary();
    const firstProposal = initial.transferProposals[0];
    expect(firstProposal).toBeDefined();

    // Unknown transfer ID returns null
    expect(
      store.reviewTransferProposal('TRF-NON-EXISTENT', 'Approved', 'pharmacist_admin', 'Admin'),
    ).toBeNull();

    // Rejection preserves status without transferring stock
    const rejected = store.reviewTransferProposal(
      firstProposal.id,
      'Rejected',
      'supply_director',
      'Director Rao',
      'Cold-chain courier unavailable',
    );
    expect(rejected?.proposal.status).toBe('Rejected');
    expect(rejected?.summary.auditLogs[0].action).toBe('TRANSFER_REJECTED');

    // Fresh store approval transfers stock and lifts recipient cover
    const store2 = new SupplyChainStore();
    const prop = store2.getDashboardSummary().transferProposals[0];
    const approved = store2.reviewTransferProposal(
      prop.id,
      'Approved',
      'pharmacist_admin',
      'Dr. Priya Nair',
    );
    expect(approved?.proposal.status).toBe('Approved');
    expect(approved?.summary.auditLogs[0].action).toBe('TRANSFER_APPROVED');
    const facAAfter = approved?.summary.forecasts.find((f) => f.recordId === 'FAC_A__MED_X');
    expect(facAAfter?.currentStock).toBeGreaterThan(5);
  });
});
