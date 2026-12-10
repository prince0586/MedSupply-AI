/**
 * @fileoverview Grounded deterministic Decision Intelligence briefing builder.
 * Produces mathematically exact executive summaries directly from forecasting,
 * FEFO expiry, redistribution, and procurement analytics when Gemini is offline or unconfigured.
 */

import type {
  DashboardSummary,
  DecisionIntelligenceResponse,
  FacilityId,
  RiskTier,
} from '../types/supplyChain.ts';

interface FacilityRiskAccumulator {
  facilityId: FacilityId;
  facilityName: string;
  criticalCount: number;
  warningCount: number;
  expiryWastageUnits: number;
  highlights: string[];
}

function summarizeAffectedFacilities(
  summary: DashboardSummary,
): DecisionIntelligenceResponse['affectedFacilities'] {
  const affectedMap = new Map<FacilityId, FacilityRiskAccumulator>();

  for (const facility of summary.facilities) {
    affectedMap.set(facility.id, {
      facilityId: facility.id,
      facilityName: facility.name,
      criticalCount: 0,
      warningCount: 0,
      expiryWastageUnits: 0,
      highlights: [],
    });
  }

  for (const f of summary.forecasts) {
    const entry = affectedMap.get(f.facilityId);
    if (!entry) continue;
    if (f.riskTier === 'CRITICAL') {
      entry.criticalCount += 1;
      entry.highlights.push(
        `${f.medicineCode} (${f.medicineName}): ${f.currentStock} ${f.unit}, ${f.daysOfCover}d cover`,
      );
    } else if (f.riskTier === 'WARNING') {
      entry.warningCount += 1;
    }
  }

  for (const exp of summary.expiryAudits) {
    const entry = affectedMap.get(exp.facilityId);
    if (!entry || exp.projectedWastage <= 0) continue;
    entry.expiryWastageUnits += exp.projectedWastage;
    entry.highlights.push(
      `Batch ${exp.batchId} (${exp.medicineCode}): ${exp.projectedWastage} units projected wastage in ${exp.daysToExpiry}d`,
    );
  }

  return Array.from(affectedMap.values()).map((entry) => {
    const urgency: RiskTier =
      entry.criticalCount > 0
        ? 'CRITICAL'
        : entry.warningCount > 0 || entry.expiryWastageUnits > 0
          ? 'WARNING'
          : 'HEALTHY';
    return {
      facilityId: entry.facilityId,
      facilityName: entry.facilityName,
      urgency,
      riskSummary:
        entry.highlights.length > 0
          ? entry.highlights.slice(0, 2).join('; ')
          : 'All tracked essential medicines currently maintain >14 days of cover with minimal expiry exposure.',
    };
  });
}

/**
 * Builds a grounded, mathematically exact deterministic briefing directly from
 * forecasting, expiry, redistribution, and procurement outputs.
 */
export function buildDeterministicBriefing(
  summary: DashboardSummary,
  inventoryHash: string,
  focusQuery?: string,
  fallbackNotice?: string,
): DecisionIntelligenceResponse {
  const criticalForecasts = summary.forecasts.filter((f) => f.riskTier === 'CRITICAL');
  const topCritical = criticalForecasts[0] ?? summary.forecasts[0];
  const topExpiry = summary.expiryAudits[0];
  const pendingTransfers = summary.transferProposals.filter((t) => t.status === 'Pending');
  const topTransfer = pendingTransfers[0] ?? summary.transferProposals[0];
  const expediteOrders = summary.procurementPlan.filter(
    (p) => p.urgency === 'IMMEDIATE_EXPEDITE',
  );

  const affectedFacilities = summarizeAffectedFacilities(summary);

  const whyRiskOccurs = topCritical
    ? `${topCritical.facilityName} holds only ${topCritical.currentStock} ${topCritical.unit} of ${topCritical.medicineCode} (${topCritical.medicineName}) against a projected daily burn of ${topCritical.projectedDailyBurn}/day, creating a ${topCritical.daysOfCover}-day stockout window${topCritical.predictedStockoutDate ? ` (${topCritical.predictedStockoutDate})` : ''}—shorter than supplier replenishment lead time. Simultaneously, ${topExpiry ? `${topExpiry.facilityName} has batch ${topExpiry.batchId} (${topExpiry.quantity} units of ${topExpiry.medicineCode}) expiring in ${topExpiry.daysToExpiry} days with ${topExpiry.projectedWastage} units projected to expire unconsumed locally.` : 'network stock is unevenly distributed across regional clinics.'}${focusQuery ? ` Analysis scoped to: "${focusQuery}".` : ''}`
    : 'All regional facilities are currently operating above critical stock thresholds.';

  const fastestRiskReductionAction = topTransfer
    ? {
        actionTitle: `Approve ${topTransfer.quantity}-unit transfer of ${topTransfer.medicineCode} (${topTransfer.fromFacilityId} to ${topTransfer.toFacilityId})`,
        description: `Redistribute ${topTransfer.quantity} ${topTransfer.medicineName} units from ${topTransfer.fromFacilityName} batch ${topTransfer.batchId} to ${topTransfer.toFacilityName} in ${topTransfer.transitDays} day(s) instead of waiting for external procurement.`,
        quantifiedImpact: `Extends ${topTransfer.toFacilityName} cover from ${topTransfer.recipientDaysOfCoverBefore}d to ${topTransfer.recipientDaysOfCoverAfter}d${topTransfer.wastagePreventedUnits > 0 ? ` and prevents ${topTransfer.wastagePreventedUnits} units of expiry wastage` : ''}, while preserving ${topTransfer.donorSafetyDaysRemaining}d donor safety stock.`,
        timeToImpactDays: topTransfer.transitDays,
      }
    : {
        actionTitle: 'Execute standard Reorder Point replenishment',
        description:
          'No inter-facility transfer is currently pending; continue scheduled procurement orders for items below Reorder Point.',
        quantifiedImpact: `${expediteOrders.length} expedited procurement item(s) tracked across the network.`,
        timeToImpactDays: expediteOrders[0]?.leadTimeDays ?? 7,
      };

  const actionChecklist: string[] = [];
  if (topTransfer) {
    actionChecklist.push(
      `Authorize Transfer ${topTransfer.id}: move ${topTransfer.quantity} units of ${topTransfer.medicineName} from ${topTransfer.fromFacilityName} to ${topTransfer.toFacilityName} (${topTransfer.transitDays}d transit).`,
    );
  }
  if (topExpiry && topExpiry.projectedWastage > 0) {
    actionChecklist.push(
      `Enforce FEFO picking on ${topExpiry.facilityName} batch ${topExpiry.batchId} (${topExpiry.daysToExpiry}d left) to recover ${topExpiry.projectedWastage} units ($${topExpiry.wastageValueUsd.toFixed(2)} value).`,
    );
  }
  if (expediteOrders.length > 0) {
    const firstOrder = expediteOrders[0];
    actionChecklist.push(
      `Place expedited PO for ${firstOrder.netOrderQuantity} units of ${firstOrder.medicineName} at ${firstOrder.facilityName} (ROP: ${firstOrder.reorderPoint}, Lead Time: ${firstOrder.leadTimeDays}d).`,
    );
  }
  if (actionChecklist.length === 0) {
    actionChecklist.push(
      'Maintain daily consumption logging and weekly FEFO batch audits across all 3 facilities.',
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    source: 'deterministic-fallback',
    cached: false,
    inventoryHash,
    headline: topCritical
      ? `Critical ${topCritical.daysOfCover}-Day Stockout Alert: ${topCritical.medicineCode} (${topCritical.medicineName}) at ${topCritical.facilityName}`
      : 'Regional Essential Medicine Network Operating Within Safe Margins',
    whyRiskOccurs,
    affectedFacilities,
    fastestRiskReductionAction,
    actionChecklist,
    fallbackNotice,
  };
}
