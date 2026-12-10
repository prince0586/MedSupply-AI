/**
 * @fileoverview Deterministic seed dataset for MedSupply AI embedding the exact benchmark
 * across 3 facilities and 6 essential medicines with 30-day consumption logs and FEFO batches.
 */

import type {
  ConsumptionEntry,
  Facility,
  FacilityId,
  FacilityInventoryRecord,
  InventoryBatch,
  Medicine,
} from '../types/supplyChain.ts';

/** Canonical reference date used for deterministic forecasting and expiry math. */
export const BENCHMARK_REFERENCE_DATE = '2026-12-09';

/** Transit times in days between regional healthcare facilities. */
export const TRANSIT_MATRIX: Record<FacilityId, Record<FacilityId, number>> = {
  FAC_A: { FAC_A: 0, FAC_B: 1, FAC_C: 2 },
  FAC_B: { FAC_A: 1, FAC_B: 0, FAC_C: 1.5 },
  FAC_C: { FAC_A: 2, FAC_B: 1.5, FAC_C: 0 },
};

/** Three regional last-mile healthcare facilities. */
export const SEED_FACILITIES: readonly Facility[] = [
  {
    id: 'FAC_A',
    name: 'Facility A – Metro General',
    region: 'Metro North District',
    tier: 'Tertiary Referral Hospital',
    coldChainCapable: true,
    populationServed: 185000,
  },
  {
    id: 'FAC_B',
    name: 'Facility B – District Care',
    region: 'Central Valley Corridor',
    tier: 'Secondary District Hospital',
    coldChainCapable: true,
    populationServed: 92000,
  },
  {
    id: 'FAC_C',
    name: 'Facility C – Community Health Center',
    region: 'Eastern Rural Belt',
    tier: 'Primary Community Clinic',
    coldChainCapable: true,
    populationServed: 41000,
  },
];

/** Six WHO Essential Medicines tracked across the regional supply network. */
export const SEED_MEDICINES: readonly Medicine[] = [
  {
    id: 'MED_X',
    code: 'Medicine X',
    name: 'Epinephrine 1mg',
    genericName: 'Epinephrine (Adrenaline) 1mg/mL Injection',
    category: 'Emergency / Anaphylaxis',
    unit: 'ampoules',
    coldChainRequired: false,
    unitCostUsd: 4.5,
    supplierLeadTimeDays: 10,
    whoEssential: true,
  },
  {
    id: 'MED_Y',
    code: 'Medicine Y',
    name: 'Insulin Glargine',
    genericName: 'Insulin Glargine 100 IU/mL Prefilled Pen',
    category: 'Endocrine / Cold-Chain',
    unit: 'pens',
    coldChainRequired: true,
    unitCostUsd: 18.0,
    supplierLeadTimeDays: 12,
    whoEssential: true,
  },
  {
    id: 'MED_Z',
    code: 'Medicine Z',
    name: 'Amoxicillin 500mg',
    genericName: 'Amoxicillin Trihydrate 500mg Capsule Pack',
    category: 'Essential Antibiotic',
    unit: 'packs',
    coldChainRequired: false,
    unitCostUsd: 2.25,
    supplierLeadTimeDays: 8,
    whoEssential: true,
  },
  {
    id: 'MED_P',
    code: 'Medicine P',
    name: 'Paracetamol IV',
    genericName: 'Paracetamol 10mg/mL (100mL IV Infusion)',
    category: 'Analgesic / Antipyretic',
    unit: 'vials',
    coldChainRequired: false,
    unitCostUsd: 3.1,
    supplierLeadTimeDays: 7,
    whoEssential: true,
  },
  {
    id: 'MED_C',
    code: 'Medicine C',
    name: 'Ceftriaxone 1g',
    genericName: 'Ceftriaxone Sodium 1g Powder for Injection',
    category: 'Broad-Spectrum Antibiotic',
    unit: 'vials',
    coldChainRequired: false,
    unitCostUsd: 5.4,
    supplierLeadTimeDays: 9,
    whoEssential: true,
  },
  {
    id: 'MED_O',
    code: 'Medicine O',
    name: 'ORS Sachets',
    genericName: 'Oral Rehydration Salts (Low-Osmolarity WHO)',
    category: 'Rehydration / Pediatric',
    unit: 'sachets',
    coldChainRequired: false,
    unitCostUsd: 0.45,
    supplierLeadTimeDays: 5,
    whoEssential: true,
  },
];

/**
 * Adds a given number of days to an ISO YYYY-MM-DD date string deterministically in UTC.
 */
export function addDaysIso(baseDateIso: string, deltaDays: number): string {
  const [year, month, day] = baseDateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + Math.round(deltaDays)));
  return dt.toISOString().slice(0, 10);
}

/**
 * Builds a deterministic 30-day consumption history ending on the reference date.
 * Supports optional steady mode (zero net trend) so exact benchmark daily burns match cleanly.
 */
function buildConsumptionHistory(
  baseRate: number,
  dailyTrend: number,
  amplitude: number,
  referenceDate: string,
): ConsumptionEntry[] {
  const entries: ConsumptionEntry[] = [];
  for (let i = 29; i >= 0; i--) {
    const dayIndex = 29 - i;
    const date = addDaysIso(referenceDate, -i);
    const oscillation =
      amplitude === 0 ? 0 : Math.sin((dayIndex / 29) * Math.PI * 4) * amplitude;
    const trendOffset = (dayIndex - 14.5) * dailyTrend;
    const raw = Math.max(0.25, baseRate + trendOffset + oscillation);
    entries.push({
      date,
      units: Math.round(raw * 100) / 100,
    });
  }
  return entries;
}

function makeBatch(
  batchId: string,
  quantity: number,
  daysToExpiry: number,
  referenceDate: string,
): InventoryBatch {
  return {
    batchId,
    quantity,
    daysToExpiry,
    expiryDate: addDaysIso(referenceDate, daysToExpiry),
  };
}

/**
 * Creates a fresh deep-cloned deterministic inventory dataset matching the exact benchmark:
 * - Medicine X (Epinephrine 1mg): Facility A = 5 units (burn 1.25/day -> 4d stockout),
 *   Facility B = 100 units (includes 40 units expiring in 18 days), Facility C = 20 units.
 * - Medicine Y (Insulin Glargine): Facility A = 80, Facility B = 10, Facility C = 15.
 * - Medicine Z (Amoxicillin 500mg): Facility A = 20, Facility B = 15, Facility C = 120.
 * - Plus Paracetamol IV, Ceftriaxone 1g, and ORS Sachets across all 3 facilities.
 */
export function createSeedInventory(
  referenceDate: string = BENCHMARK_REFERENCE_DATE,
): FacilityInventoryRecord[] {
  return [
    // === Medicine X (Epinephrine 1mg) ===
    {
      id: 'FAC_A__MED_X',
      facilityId: 'FAC_A',
      medicineId: 'MED_X',
      batches: [makeBatch('EPI-A1', 5, 65, referenceDate)],
      consumptionHistory: buildConsumptionHistory(1.25, 0, 0, referenceDate),
    },
    {
      id: 'FAC_B__MED_X',
      facilityId: 'FAC_B',
      medicineId: 'MED_X',
      batches: [
        makeBatch('EPI-B1', 40, 18, referenceDate),
        makeBatch('EPI-B2', 60, 145, referenceDate),
      ],
      consumptionHistory: buildConsumptionHistory(1.0, 0, 0, referenceDate),
    },
    {
      id: 'FAC_C__MED_X',
      facilityId: 'FAC_C',
      medicineId: 'MED_X',
      batches: [makeBatch('EPI-C1', 20, 110, referenceDate)],
      consumptionHistory: buildConsumptionHistory(1.0, 0, 0.05, referenceDate),
    },

    // === Medicine Y (Insulin Glargine) ===
    {
      id: 'FAC_A__MED_Y',
      facilityId: 'FAC_A',
      medicineId: 'MED_Y',
      batches: [
        makeBatch('INS-A1', 35, 24, referenceDate),
        makeBatch('INS-A2', 45, 130, referenceDate),
      ],
      consumptionHistory: buildConsumptionHistory(1.2, 0, 0.05, referenceDate),
    },
    {
      id: 'FAC_B__MED_Y',
      facilityId: 'FAC_B',
      medicineId: 'MED_Y',
      batches: [makeBatch('INS-B1', 10, 72, referenceDate)],
      consumptionHistory: buildConsumptionHistory(2.0, 0, 0.05, referenceDate),
    },
    {
      id: 'FAC_C__MED_Y',
      facilityId: 'FAC_C',
      medicineId: 'MED_Y',
      batches: [makeBatch('INS-C1', 15, 84, referenceDate)],
      consumptionHistory: buildConsumptionHistory(1.5, 0, 0.05, referenceDate),
    },

    // === Medicine Z (Amoxicillin 500mg) ===
    {
      id: 'FAC_A__MED_Z',
      facilityId: 'FAC_A',
      medicineId: 'MED_Z',
      batches: [makeBatch('AMX-A1', 20, 95, referenceDate)],
      consumptionHistory: buildConsumptionHistory(2.0, 0, 0.08, referenceDate),
    },
    {
      id: 'FAC_B__MED_Z',
      facilityId: 'FAC_B',
      medicineId: 'MED_Z',
      batches: [makeBatch('AMX-B1', 15, 88, referenceDate)],
      consumptionHistory: buildConsumptionHistory(2.5, 0, 0.08, referenceDate),
    },
    {
      id: 'FAC_C__MED_Z',
      facilityId: 'FAC_C',
      medicineId: 'MED_Z',
      batches: [
        makeBatch('AMX-C1', 50, 22, referenceDate),
        makeBatch('AMX-C2', 70, 160, referenceDate),
      ],
      consumptionHistory: buildConsumptionHistory(1.5, 0, 0.05, referenceDate),
    },

    // === Paracetamol IV ===
    {
      id: 'FAC_A__MED_P',
      facilityId: 'FAC_A',
      medicineId: 'MED_P',
      batches: [makeBatch('PCM-A1', 48, 120, referenceDate)],
      consumptionHistory: buildConsumptionHistory(2.4, 0, 0.1, referenceDate),
    },
    {
      id: 'FAC_B__MED_P',
      facilityId: 'FAC_B',
      medicineId: 'MED_P',
      batches: [makeBatch('PCM-B1', 28, 76, referenceDate)],
      consumptionHistory: buildConsumptionHistory(2.5, 0.01, 0.1, referenceDate),
    },
    {
      id: 'FAC_C__MED_P',
      facilityId: 'FAC_C',
      medicineId: 'MED_P',
      batches: [
        makeBatch('PCM-C1', 42, 26, referenceDate),
        makeBatch('PCM-C2', 58, 140, referenceDate),
      ],
      consumptionHistory: buildConsumptionHistory(1.2, 0, 0.05, referenceDate),
    },

    // === Ceftriaxone 1g ===
    {
      id: 'FAC_A__MED_C',
      facilityId: 'FAC_A',
      medicineId: 'MED_C',
      batches: [makeBatch('CEF-A1', 12, 68, referenceDate)],
      consumptionHistory: buildConsumptionHistory(2.0, 0, 0.05, referenceDate),
    },
    {
      id: 'FAC_B__MED_C',
      facilityId: 'FAC_B',
      medicineId: 'MED_C',
      batches: [
        makeBatch('CEF-B1', 36, 20, referenceDate),
        makeBatch('CEF-B2', 44, 150, referenceDate),
      ],
      consumptionHistory: buildConsumptionHistory(1.2, 0, 0.05, referenceDate),
    },
    {
      id: 'FAC_C__MED_C',
      facilityId: 'FAC_C',
      medicineId: 'MED_C',
      batches: [makeBatch('CEF-C1', 24, 92, referenceDate)],
      consumptionHistory: buildConsumptionHistory(2.0, 0, 0.05, referenceDate),
    },

    // === ORS Sachets ===
    {
      id: 'FAC_A__MED_O',
      facilityId: 'FAC_A',
      medicineId: 'MED_O',
      batches: [makeBatch('ORS-A1', 150, 180, referenceDate)],
      consumptionHistory: buildConsumptionHistory(6.0, 0, 0.2, referenceDate),
    },
    {
      id: 'FAC_B__MED_O',
      facilityId: 'FAC_B',
      medicineId: 'MED_O',
      batches: [makeBatch('ORS-B1', 120, 165, referenceDate)],
      consumptionHistory: buildConsumptionHistory(5.0, 0, 0.15, referenceDate),
    },
    {
      id: 'FAC_C__MED_O',
      facilityId: 'FAC_C',
      medicineId: 'MED_O',
      batches: [makeBatch('ORS-C1', 42, 110, referenceDate)],
      consumptionHistory: buildConsumptionHistory(4.2, 0, 0.1, referenceDate),
    },
  ];
}
