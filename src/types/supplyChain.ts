/**
 * @fileoverview Core domain types for MedSupply AI last-mile healthcare supply chain intelligence.
 */

export type FacilityId = 'FAC_A' | 'FAC_B' | 'FAC_C';

export type RiskTier = 'CRITICAL' | 'WARNING' | 'HEALTHY';

export type UserRole = 'pharmacist_admin' | 'supply_director' | 'viewer';

export type TransferStatus = 'Pending' | 'Approved' | 'Rejected';

export type ProcurementUrgency = 'IMMEDIATE_EXPEDITE' | 'ORDER_NOW' | 'MONITOR';

const VALID_FACILITY_IDS: ReadonlySet<string> = new Set(['FAC_A', 'FAC_B', 'FAC_C']);
const VALID_RISK_TIERS: ReadonlySet<string> = new Set(['CRITICAL', 'WARNING', 'HEALTHY']);
const VALID_USER_ROLES: ReadonlySet<string> = new Set([
  'pharmacist_admin',
  'supply_director',
  'viewer',
]);

/** Runtime type guard verifying whether a string is a valid FacilityId. */
export function isFacilityId(value: string): value is FacilityId {
  return VALID_FACILITY_IDS.has(value);
}

/** Runtime type guard verifying whether a string is a valid RiskTier. */
export function isRiskTier(value: string): value is RiskTier {
  return VALID_RISK_TIERS.has(value);
}

/** Runtime type guard verifying whether a string is a valid UserRole. */
export function isUserRole(value: string): value is UserRole {
  return VALID_USER_ROLES.has(value);
}

export interface Facility {
  id: FacilityId;
  name: string;
  region: string;
  tier: string;
  coldChainCapable: boolean;
  populationServed: number;
}

export interface Medicine {
  id: string;
  code: string;
  name: string;
  genericName: string;
  category: string;
  unit: string;
  coldChainRequired: boolean;
  unitCostUsd: number;
  supplierLeadTimeDays: number;
  whoEssential: boolean;
}

export interface InventoryBatch {
  batchId: string;
  quantity: number;
  /** ISO date string YYYY-MM-DD */
  expiryDate: string;
  /** Days remaining from reference date */
  daysToExpiry: number;
}

export interface ConsumptionEntry {
  /** ISO date string YYYY-MM-DD */
  date: string;
  units: number;
}

export interface FacilityInventoryRecord {
  id: string;
  facilityId: FacilityId;
  medicineId: string;
  batches: InventoryBatch[];
  /** 30-day chronological daily consumption log */
  consumptionHistory: ConsumptionEntry[];
}

export interface DepletionPoint {
  day: number;
  date: string;
  projectedStock: number;
  safetyThreshold: number;
}

export interface StockoutForecast {
  recordId: string;
  facilityId: FacilityId;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  medicineCode: string;
  unit: string;
  currentStock: number;
  avgDailyBurn: number;
  ewmaBurnRate: number;
  trendPerDay: number;
  projectedDailyBurn: number;
  daysOfCover: number;
  predictedStockoutDate: string | null;
  riskTier: RiskTier;
  depletionSeries: DepletionPoint[];
}

export interface ExpiryAuditItem {
  batchId: string;
  facilityId: FacilityId;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  medicineCode: string;
  quantity: number;
  expiryDate: string;
  daysToExpiry: number;
  dailyBurnRate: number;
  projectedConsumptionBeforeExpiry: number;
  projectedWastage: number;
  wastageValueUsd: number;
  severity: 'HIGH_WASTAGE' | 'MODERATE_RISK' | 'LOW_RISK';
  recommendedAction: string;
}

export interface TransferProposal {
  id: string;
  medicineId: string;
  medicineName: string;
  medicineCode: string;
  fromFacilityId: FacilityId;
  fromFacilityName: string;
  toFacilityId: FacilityId;
  toFacilityName: string;
  batchId: string;
  batchExpiryDate: string;
  batchDaysToExpiry: number;
  quantity: number;
  transitDays: number;
  consumptionWindowDays: number;
  donorSafetyDaysRemaining: number;
  recipientDaysOfCoverBefore: number;
  recipientDaysOfCoverAfter: number;
  wastagePreventedUnits: number;
  status: TransferStatus;
  rationale: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewReason?: string;
}

export interface ProcurementRecommendation {
  recordId: string;
  facilityId: FacilityId;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  medicineCode: string;
  currentStock: number;
  projectedDailyBurn: number;
  leadTimeDays: number;
  safetyStock: number;
  reorderPoint: number;
  netOrderQuantity: number;
  estimatedCostUsd: number;
  daysOfCover: number;
  urgency: ProcurementUrgency;
  alertMessage: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  actorName: string;
  action: string;
  entityType: 'TRANSFER_PROPOSAL' | 'INVENTORY' | 'SIMULATION';
  entityId: string;
  summary: string;
}

export interface DecisionIntelligenceResponse {
  generatedAt: string;
  source: 'gemini-4-hydrogen' | 'deterministic-fallback';
  cached: boolean;
  inventoryHash: string;
  headline: string;
  whyRiskOccurs: string;
  affectedFacilities: Array<{
    facilityId: FacilityId;
    facilityName: string;
    riskSummary: string;
    urgency: RiskTier;
  }>;
  fastestRiskReductionAction: {
    actionTitle: string;
    description: string;
    quantifiedImpact: string;
    timeToImpactDays: number;
  };
  actionChecklist: string[];
  fallbackNotice?: string;
}

export interface DashboardSummary {
  referenceDate: string;
  demandMultiplier: number;
  kpis: {
    totalMedicinesTracked: number;
    totalFacilityMedicinePairs: number;
    atRiskUnder7Days: number;
    expiringSoonUnder30Days: number;
    projectedWastageUnits: number;
    suggestedTransfersCount: number;
    pendingTransfersCount: number;
  };
  facilities: Facility[];
  medicines: Medicine[];
  inventory: FacilityInventoryRecord[];
  forecasts: StockoutForecast[];
  expiryAudits: ExpiryAuditItem[];
  transferProposals: TransferProposal[];
  procurementPlan: ProcurementRecommendation[];
  auditLogs: AuditLogEntry[];
  computeTimeMs: number;
  storageMode: 'firestore' | 'in-memory-fallback';
}
