/**
 * @fileoverview Responsive 4-card KPI strip (2x2 mobile grid -> 4-column desktop strip).
 */

import type { DashboardSummary } from '../types/supplyChain.ts';

interface KpiStripProps {
  kpis: DashboardSummary['kpis'];
}

export function KpiStrip({ kpis }: KpiStripProps) {
  return (
    <section aria-label="Key Supply Chain Indicators">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-1 text-xs font-medium text-[#475569] sm:text-sm">
            <span>Total Medicines Tracked</span>
            <span
              className="material-symbols-outlined shrink-0 text-[20px] text-[#0B57D0]"
              aria-hidden="true"
            >
              medication
            </span>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#0F172A] sm:mt-3 sm:text-3xl">
            {kpis.totalMedicinesTracked}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            {kpis.totalFacilityMedicinePairs} active pairs
          </p>
        </div>

        <div className="rounded-xl border border-[#CBD5E1] bg-white p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-1 text-xs font-medium text-[#475569] sm:text-sm">
            <span>At Risk (&lt;= 7d Cover)</span>
            <span
              className="material-symbols-outlined shrink-0 text-[20px] text-[#B3261E]"
              aria-hidden="true"
            >
              error
            </span>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#B3261E] sm:mt-3 sm:text-3xl">
            {kpis.atRiskUnder7Days}
          </p>
          <p className="mt-1 text-xs text-[#475569]">Critical stockout alerts</p>
        </div>

        <div className="rounded-xl border border-[#CBD5E1] bg-white p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-1 text-xs font-medium text-[#475569] sm:text-sm">
            <span>Expiring Soon (&lt;= 30d)</span>
            <span
              className="material-symbols-outlined shrink-0 text-[20px] text-[#92400E]"
              aria-hidden="true"
            >
              event_busy
            </span>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#92400E] sm:mt-3 sm:text-3xl">
            {kpis.expiringSoonUnder30Days}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            <span className="font-mono-tabular">{kpis.projectedWastageUnits}</span> units at
            risk
          </p>
        </div>

        <div className="rounded-xl border border-[#CBD5E1] bg-white p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-1 text-xs font-medium text-[#475569] sm:text-sm">
            <span>Suggested Transfers</span>
            <span
              className="material-symbols-outlined shrink-0 text-[20px] text-[#146C2E]"
              aria-hidden="true"
            >
              local_shipping
            </span>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#146C2E] sm:mt-3 sm:text-3xl">
            {kpis.suggestedTransfersCount}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            <span className="font-mono-tabular">{kpis.pendingTransfersCount}</span> pending
            approval
          </p>
        </div>
      </div>
    </section>
  );
}
