/**
 * @fileoverview Pure constrained Smart Resource Redistribution engine.
 * Matches surplus donor batches to critically low recipient facilities while strictly enforcing:
 * 1. Donor post-transfer safety stock >= 7 days of local burn.
 * 2. Batch shelf-life > transitTime + recipient consumptionWindow.
 * 3. Shortest transit time and FEFO wastage prevention priority.
 */

import type {
  FacilityId,
  FacilityInventoryRecord,
  InventoryBatch,
  StockoutForecast,
  TransferProposal,
  TransferStatus,
} from '../types/supplyChain.ts';

export const DONOR_SAFETY_DAYS = 7;
export const TARGET_RECIPIENT_COVER_DAYS = 14;

export interface TransferDecisionRecord {
  status: TransferStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewReason?: string;
}

/**
 * Generates constrained donor-to-recipient transfer proposals across all medicines.
 * Time Complexity: O(M * F log F) where M is medicines and F is facilities.
 */
export function generateTransferProposals(
  records: readonly FacilityInventoryRecord[],
  forecasts: readonly StockoutForecast[],
  transitMatrix: Record<FacilityId, Record<FacilityId, number>>,
  existingDecisions: ReadonlyMap<string, TransferDecisionRecord> = new Map(),
): TransferProposal[] {
  const recordById = new Map(records.map((r) => [r.id, r]));
  const forecastsByMedicine = new Map<string, StockoutForecast[]>();

  for (const forecast of forecasts) {
    const group = forecastsByMedicine.get(forecast.medicineId) ?? [];
    group.push(forecast);
    forecastsByMedicine.set(forecast.medicineId, group);
  }

  const proposals: TransferProposal[] = [];

  for (const [medicineId, medForecasts] of forecastsByMedicine.entries()) {
    // Recipients are CRITICAL or WARNING facilities sorted by lowest Days of Cover
    const recipients = medForecasts
      .filter((f) => f.riskTier === 'CRITICAL' || f.riskTier === 'WARNING')
      .sort((a, b) => a.daysOfCover - b.daysOfCover);

    // Track remaining available units per donor facility & per batch during matching
    const donorTotalAvailable = new Map<FacilityId, number>();
    const donorBatchAvailable = new Map<string, number>();

    for (const f of medForecasts) {
      const donorSafetyUnits = Math.ceil(f.projectedDailyBurn * DONOR_SAFETY_DAYS);
      const surplus = Math.max(0, Math.floor(f.currentStock - donorSafetyUnits));
      donorTotalAvailable.set(f.facilityId, surplus);

      const rec = recordById.get(f.recordId);
      if (rec) {
        for (const batch of rec.batches) {
          donorBatchAvailable.set(`${f.facilityId}:${batch.batchId}`, Math.floor(batch.quantity));
        }
      }
    }

    for (const recipient of recipients) {
      if (recipient.projectedDailyBurn <= 0) {
        continue;
      }

      const desiredStock = Math.ceil(recipient.projectedDailyBurn * TARGET_RECIPIENT_COVER_DAYS);
      let remainingNeed = Math.max(0, Math.ceil(desiredStock - recipient.currentStock));
      if (remainingNeed <= 0) {
        continue;
      }

      // Candidate donors with surplus above 7-day safety stock, ranked by shortest transit time
      const candidateDonors = medForecasts
        .filter((candidate) => {
          if (candidate.facilityId === recipient.facilityId) return false;
          if (candidate.daysOfCover <= DONOR_SAFETY_DAYS + 2) return false;
          return (donorTotalAvailable.get(candidate.facilityId) ?? 0) > 0;
        })
        .sort((a, b) => {
          const transitA = transitMatrix[a.facilityId][recipient.facilityId];
          const transitB = transitMatrix[b.facilityId][recipient.facilityId];
          if (transitA !== transitB) return transitA - transitB;
          return b.daysOfCover - a.daysOfCover;
        });

      for (const donor of candidateDonors) {
        if (remainingNeed <= 0) break;

        const donorRecord = recordById.get(donor.recordId);
        if (!donorRecord) continue;

        const transitDays = transitMatrix[donor.facilityId][recipient.facilityId];
        const donorSurplus = donorTotalAvailable.get(donor.facilityId) ?? 0;
        if (donorSurplus <= 0) continue;

        // Sort donor batches in FEFO order so near-expiry batches with valid remaining shelf-life are rescued first
        const fefoBatches = [...donorRecord.batches]
          .filter((b) => (donorBatchAvailable.get(`${donor.facilityId}:${b.batchId}`) ?? 0) > 0)
          .sort((a, b) => a.daysToExpiry - b.daysToExpiry);

        for (const batch of fefoBatches) {
          if (remainingNeed <= 0) break;

          const currentSurplus = donorTotalAvailable.get(donor.facilityId) ?? 0;
          const batchKey = `${donor.facilityId}:${batch.batchId}`;
          const batchAvail = donorBatchAvailable.get(batchKey) ?? 0;
          if (currentSurplus <= 0 || batchAvail <= 0) continue;

          // Constraint 2: shelf-life must strictly exceed transitTime + consumptionWindow
          // Max units recipient can consume before batch expiry (accounting for transit + existing stock)
          const usableDaysAtRecipient = batch.daysToExpiry - transitDays - 1;
          if (usableDaysAtRecipient <= 0) {
            continue;
          }
          const maxConsumableBeforeExpiry = Math.floor(
            usableDaysAtRecipient * recipient.projectedDailyBurn,
          );
          if (maxConsumableBeforeExpiry <= 0) {
            continue;
          }

          const transferQty = Math.min(
            remainingNeed,
            currentSurplus,
            batchAvail,
            maxConsumableBeforeExpiry,
          );
          if (transferQty <= 0) {
            continue;
          }

          const consumptionWindowDays = roundTo(transferQty / recipient.projectedDailyBurn, 1);
          if (batch.daysToExpiry <= transitDays + consumptionWindowDays) {
            continue;
          }

          // Compute donor remaining stock & safety days after transfer
          const donorRemainingAfter = donor.currentStock - (donorSurplus - currentSurplus) - transferQty;
          const donorSafetyDaysRemaining =
            donor.projectedDailyBurn > 0
              ? roundTo(donorRemainingAfter / donor.projectedDailyBurn, 1)
              : 999;

          // Double-check strict donor safety stock >= 7 days invariant
          if (donorSafetyDaysRemaining < DONOR_SAFETY_DAYS) {
            continue;
          }

          const recipientDaysOfCoverAfter = roundTo(
            (recipient.currentStock + transferQty) / recipient.projectedDailyBurn,
            1,
          );

          // Quantify wastage prevented if this batch was projected to expire before donor local consumption
          const donorProjectedConsumption = donor.projectedDailyBurn * batch.daysToExpiry;
          const batchWastageBefore = Math.max(0, batch.quantity - donorProjectedConsumption);
          const wastagePreventedUnits = roundTo(Math.min(transferQty, batchWastageBefore), 1);

          const proposalId = `TRF-${medicineId}-${donor.facilityId}-${recipient.facilityId}-${batch.batchId}`;
          const savedDecision = existingDecisions.get(proposalId);

          const rationale =
            wastagePreventedUnits > 0
              ? `Rescues ${wastagePreventedUnits} expiring ${recipient.unit} from batch ${batch.batchId} (${batch.daysToExpiry}d expiry) while lifting ${recipient.facilityName} from ${recipient.daysOfCover}d to ${recipientDaysOfCoverAfter}d cover (${transitDays}d transit).`
              : `Balances network stock in ${transitDays}d transit, extending ${recipient.facilityName} cover from ${recipient.daysOfCover}d to ${recipientDaysOfCoverAfter}d while keeping ${donor.facilityName} at ${donorSafetyDaysRemaining}d safety stock.`;

          proposals.push({
            id: proposalId,
            medicineId,
            medicineName: recipient.medicineName,
            medicineCode: recipient.medicineCode,
            fromFacilityId: donor.facilityId,
            fromFacilityName: donor.facilityName,
            toFacilityId: recipient.facilityId,
            toFacilityName: recipient.facilityName,
            batchId: batch.batchId,
            batchExpiryDate: batch.expiryDate,
            batchDaysToExpiry: batch.daysToExpiry,
            quantity: transferQty,
            transitDays,
            consumptionWindowDays,
            donorSafetyDaysRemaining,
            recipientDaysOfCoverBefore: recipient.daysOfCover,
            recipientDaysOfCoverAfter,
            wastagePreventedUnits,
            status: savedDecision?.status ?? 'Pending',
            rationale,
            reviewedBy: savedDecision?.reviewedBy,
            reviewedAt: savedDecision?.reviewedAt,
            reviewReason: savedDecision?.reviewReason,
          });

          donorTotalAvailable.set(donor.facilityId, currentSurplus - transferQty);
          donorBatchAvailable.set(batchKey, batchAvail - transferQty);
          remainingNeed -= transferQty;
        }
      }
    }
  }

  return proposals.sort((a, b) => {
    if (a.recipientDaysOfCoverBefore !== b.recipientDaysOfCoverBefore) {
      return a.recipientDaysOfCoverBefore - b.recipientDaysOfCoverBefore;
    }
    return b.wastagePreventedUnits - a.wastagePreventedUnits;
  });
}

/**
 * Pure inventory mutation applying an approved transfer proposal.
 * Deducts transferred quantity from donor batch and adds a received batch to recipient.
 */
export function applyApprovedTransfer(
  records: readonly FacilityInventoryRecord[],
  proposal: TransferProposal,
): FacilityInventoryRecord[] {
  return records.map((record) => {
    if (
      record.facilityId === proposal.fromFacilityId &&
      record.medicineId === proposal.medicineId
    ) {
      const updatedBatches: InventoryBatch[] = record.batches
        .map((batch) => {
          if (batch.batchId !== proposal.batchId) {
            return { ...batch };
          }
          return {
            ...batch,
            quantity: Math.max(0, batch.quantity - proposal.quantity),
          };
        })
        .filter((batch) => batch.quantity > 0);

      return {
        ...record,
        batches: updatedBatches,
      };
    }

    if (
      record.facilityId === proposal.toFacilityId &&
      record.medicineId === proposal.medicineId
    ) {
      const transferredBatchId = `${proposal.batchId}-TRF`;
      const existingTransferred = record.batches.find(
        (b) => b.batchId === transferredBatchId,
      );
      const updatedBatches: InventoryBatch[] = existingTransferred
        ? record.batches.map((b) =>
            b.batchId === transferredBatchId
              ? { ...b, quantity: b.quantity + proposal.quantity }
              : { ...b },
          )
        : [
            ...record.batches.map((b) => ({ ...b })),
            {
              batchId: transferredBatchId,
              quantity: proposal.quantity,
              expiryDate: proposal.batchExpiryDate,
              daysToExpiry: Math.max(1, Math.round(proposal.batchDaysToExpiry - proposal.transitDays)),
            },
          ];

      return {
        ...record,
        batches: updatedBatches,
      };
    }

    return record;
  });
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
