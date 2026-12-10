/**
 * @fileoverview Server-side deterministic supply-chain repository and orchestration engine.
 * Coordinates seeded inventory state, transfer approvals, what-if simulations, and audit logs.
 */

import { performance } from 'node:perf_hooks';
import {
  BENCHMARK_REFERENCE_DATE,
  SEED_FACILITIES,
  SEED_MEDICINES,
  TRANSIT_MATRIX,
  createSeedInventory,
} from '../data/seedData.ts';
import { auditMedicineExpiry } from '../services/expiryService.ts';
import { forecastAllInventory } from '../services/forecastingService.ts';
import { generateProcurementPlan } from '../services/procurementService.ts';
import {
  applyApprovedTransfer,
  generateTransferProposals,
  type TransferDecisionRecord,
} from '../services/redistributionService.ts';
import { clearDecisionCache } from '../services/decisionIntelligenceService.ts';
import type {
  AuditLogEntry,
  DashboardSummary,
  FacilityInventoryRecord,
  TransferProposal,
  UserRole,
} from '../types/supplyChain.ts';

export class SupplyChainStore {
  private inventory: FacilityInventoryRecord[];
  private demandMultiplier: number;
  private decisions: Map<string, TransferDecisionRecord>;
  private archivedProposals: Map<string, TransferProposal>;
  private auditLogs: AuditLogEntry[];
  private referenceDate: string;

  constructor(referenceDate: string = BENCHMARK_REFERENCE_DATE) {
    this.referenceDate = referenceDate;
    this.inventory = createSeedInventory(referenceDate);
    this.demandMultiplier = 1;
    this.decisions = new Map();
    this.archivedProposals = new Map();
    this.auditLogs = [
      {
        id: 'AUD-SEED-001',
        timestamp: `${referenceDate}T08:00:00.000Z`,
        actorRole: 'supply_director',
        actorName: 'System Seed Initializer',
        action: 'BENCHMARK_SEED_INITIALIZED',
        entityType: 'SIMULATION',
        entityId: 'NETWORK_BASELINE',
        summary:
          'Initialized 3 regional facilities and 6 WHO essential medicines with 30-day consumption telemetry.',
      },
    ];
  }

  /**
   * Resets inventory, transfer decisions, demand multiplier, and audit logs to exact benchmark state.
   */
  public reset(actorRole: UserRole = 'pharmacist_admin', actorName: string = 'Authorized Operator'): DashboardSummary {
    this.inventory = createSeedInventory(this.referenceDate);
    this.demandMultiplier = 1;
    this.decisions.clear();
    this.archivedProposals.clear();
    clearDecisionCache();
    this.auditLogs = [
      {
        id: `AUD-RESET-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole,
        actorName,
        action: 'SIMULATION_RESET',
        entityType: 'SIMULATION',
        entityId: 'NETWORK_BASELINE',
        summary: 'Reset facility stocks, demand surge multiplier (1.0x), and pending transfer proposals to baseline.',
      },
    ];
    return this.getDashboardSummary();
  }

  /**
   * Updates the What-If demand surge multiplier (e.g. 0.5x to 3.0x).
   */
  public setDemandMultiplier(
    multiplier: number,
    actorRole: UserRole,
    actorName: string,
  ): DashboardSummary {
    this.demandMultiplier = Math.round(multiplier * 100) / 100;
    this.auditLogs.unshift({
      id: `AUD-SIM-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorRole,
      actorName,
      action: 'DEMAND_SURGE_UPDATED',
      entityType: 'SIMULATION',
      entityId: 'DEMAND_MULTIPLIER',
      summary: `Adjusted regional demand multiplier to ${this.demandMultiplier.toFixed(2)}x in What-If Simulator.`,
    });
    return this.getDashboardSummary();
  }

  /**
   * Adjusts on-hand quantity for a specific facility-medicine record (updates earliest active batch
   * or creates a stock adjustment batch cleanly).
   */
  public updateInventoryStock(
    recordId: string,
    newTotalUnits: number,
    actorRole: UserRole,
    actorName: string,
  ): DashboardSummary | null {
    const idx = this.inventory.findIndex((r) => r.id === recordId);
    if (idx === -1) return null;

    const existing = this.inventory[idx];
    const currentTotal = existing.batches.reduce((sum, b) => sum + b.quantity, 0);
    const delta = newTotalUnits - currentTotal;

    let updatedBatches = existing.batches.map((b) => ({ ...b }));

    if (newTotalUnits === 0) {
      updatedBatches = [];
    } else if (updatedBatches.length === 0) {
      updatedBatches = [
        {
          batchId: `${existing.medicineId}-ADJ1`,
          quantity: newTotalUnits,
          expiryDate: '2027-03-09',
          daysToExpiry: 90,
        },
      ];
    } else if (delta > 0) {
      // Add new stock to longest shelf-life batch
      const longestIdx = updatedBatches.reduce(
        (best, b, i, arr) => (b.daysToExpiry > arr[best].daysToExpiry ? i : best),
        0,
      );
      updatedBatches[longestIdx].quantity = Math.round((updatedBatches[longestIdx].quantity + delta) * 100) / 100;
    } else if (delta < 0) {
      // Deduct in FEFO order
      let remainingToRemove = Math.abs(delta);
      updatedBatches.sort((a, b) => a.daysToExpiry - b.daysToExpiry);
      updatedBatches = updatedBatches
        .map((b) => {
          if (remainingToRemove <= 0) return b;
          const deduction = Math.min(b.quantity, remainingToRemove);
          remainingToRemove -= deduction;
          return {
            ...b,
            quantity: Math.round((b.quantity - deduction) * 100) / 100,
          };
        })
        .filter((b) => b.quantity > 0);
    }

    this.inventory = this.inventory.map((rec, i) =>
      i === idx ? { ...rec, batches: updatedBatches } : rec,
    );

    this.auditLogs.unshift({
      id: `AUD-INV-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorRole,
      actorName,
      action: 'INVENTORY_ADJUSTED',
      entityType: 'INVENTORY',
      entityId: recordId,
      summary: `Updated ${recordId} stock from ${currentTotal} to ${newTotalUnits} units.`,
    });

    return this.getDashboardSummary();
  }

  /**
   * Approves or rejects a Transfer Proposal. On approval, atomically transfers batch inventory
   * from donor to recipient and appends an audit record.
   */
  public reviewTransferProposal(
    proposalId: string,
    decision: 'Approved' | 'Rejected',
    actorRole: UserRole,
    actorName: string,
    reason?: string,
  ): { proposal: TransferProposal; summary: DashboardSummary } | null {
    const currentSummary = this.getDashboardSummary();
    const proposal = currentSummary.transferProposals.find((p) => p.id === proposalId);
    if (!proposal) return null;

    if (proposal.status !== 'Pending') {
      return { proposal, summary: currentSummary };
    }

    const reviewedAt = new Date().toISOString();
    const decisionRecord: TransferDecisionRecord = {
      status: decision,
      reviewedBy: actorName,
      reviewedAt,
      reviewReason: reason?.trim() || (decision === 'Approved' ? 'Authorized for immediate dispatch' : 'Deferred by supply officer'),
    };

    this.decisions.set(proposalId, decisionRecord);

    const finalizedProposal: TransferProposal = {
      ...proposal,
      ...decisionRecord,
    };
    this.archivedProposals.set(proposalId, finalizedProposal);

    if (decision === 'Approved') {
      this.inventory = applyApprovedTransfer(this.inventory, proposal);
    }

    this.auditLogs.unshift({
      id: `AUD-TRF-${Date.now()}`,
      timestamp: reviewedAt,
      actorRole,
      actorName,
      action: decision === 'Approved' ? 'TRANSFER_APPROVED' : 'TRANSFER_REJECTED',
      entityType: 'TRANSFER_PROPOSAL',
      entityId: proposalId,
      summary: `${decision} transfer of ${proposal.quantity} units of ${proposal.medicineCode} (${proposal.medicineName}) from ${proposal.fromFacilityName} to ${proposal.toFacilityName} (batch ${proposal.batchId}).`,
    });

    return {
      proposal: finalizedProposal,
      summary: this.getDashboardSummary(),
    };
  }

  /**
   * Computes the full, fresh supply-chain snapshot (forecasts, expiry audits,
   * transfer proposals, procurement plan, KPIs, and audit logs) in < 15ms.
   */
  public getDashboardSummary(): DashboardSummary {
    const start = performance.now();

    const forecasts = forecastAllInventory(
      this.inventory,
      SEED_FACILITIES,
      SEED_MEDICINES,
      this.referenceDate,
      this.demandMultiplier,
    );

    const expiryAudits = auditMedicineExpiry(
      this.inventory,
      forecasts,
      SEED_FACILITIES,
      SEED_MEDICINES,
      30,
    );

    const dynamicProposals = generateTransferProposals(
      this.inventory,
      forecasts,
      TRANSIT_MATRIX,
      this.decisions,
    );

    // Merge archived approved/rejected proposals so personnel can always inspect completed actions
    const proposalById = new Map<string, TransferProposal>();
    for (const p of dynamicProposals) {
      proposalById.set(p.id, p);
    }
    for (const [id, archived] of this.archivedProposals.entries()) {
      if (!proposalById.has(id)) {
        proposalById.set(id, archived);
      }
    }

    const transferProposals = Array.from(proposalById.values()).sort((a, b) => {
      if (a.status === 'Pending' && b.status !== 'Pending') return -1;
      if (a.status !== 'Pending' && b.status === 'Pending') return 1;
      return a.recipientDaysOfCoverBefore - b.recipientDaysOfCoverBefore;
    });

    const procurementPlan = generateProcurementPlan(forecasts, SEED_MEDICINES);

    const atRiskUnder7Days = forecasts.filter((f) => f.daysOfCover <= 7).length;
    const expiringSoonUnder30Days = expiryAudits.length;
    const projectedWastageUnits = Math.round(
      expiryAudits.reduce((sum, e) => sum + e.projectedWastage, 0) * 10,
    ) / 10;
    const pendingTransfersCount = transferProposals.filter((t) => t.status === 'Pending').length;

    const computeTimeMs = Math.round((performance.now() - start) * 100) / 100;

    return {
      referenceDate: this.referenceDate,
      demandMultiplier: this.demandMultiplier,
      kpis: {
        totalMedicinesTracked: SEED_MEDICINES.length,
        totalFacilityMedicinePairs: forecasts.length,
        atRiskUnder7Days,
        expiringSoonUnder30Days,
        projectedWastageUnits,
        suggestedTransfersCount: transferProposals.length,
        pendingTransfersCount,
      },
      facilities: [...SEED_FACILITIES],
      medicines: [...SEED_MEDICINES],
      inventory: this.inventory.map((rec) => ({
        ...rec,
        batches: rec.batches.map((b) => ({ ...b })),
        consumptionHistory: rec.consumptionHistory.map((c) => ({ ...c })),
      })),
      forecasts,
      expiryAudits,
      transferProposals,
      procurementPlan,
      auditLogs: [...this.auditLogs].slice(0, 50),
      computeTimeMs,
      storageMode: 'in-memory-fallback',
    };
  }
}
