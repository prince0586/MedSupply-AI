/**
 * @fileoverview Intelligent Procurement Planning view (Module 4).
 * Displays Reorder Point (ROP = dailyDemand * leadTime + safetyStock), lead-time urgency alerts,
 * net order recommendations, responsive Stock vs ROP chart, and stacked mobile cards.
 */

import { useMemo } from 'react';
import type { DashboardSummary } from '../types/supplyChain.ts';
import { AccessibleGoogleChart } from './AccessibleGoogleChart.tsx';
import { ProcurementUrgencyIndicator } from './RiskBadge.tsx';

interface ProcurementViewProps {
  summary: DashboardSummary;
}

export function ProcurementView({ summary }: ProcurementViewProps) {
  const totalEstimatedSpend = useMemo(
    () =>
      summary.procurementPlan.reduce((sum, item) => sum + item.estimatedCostUsd, 0),
    [summary.procurementPlan],
  );

  const immediateCount = useMemo(
    () =>
      summary.procurementPlan.filter((p) => p.urgency === 'IMMEDIATE_EXPEDITE')
        .length,
    [summary.procurementPlan],
  );

  const chartRows = useMemo(() => {
    return summary.procurementPlan.slice(0, 8).map((item) => ({
      category: `${item.facilityId.replace('FAC_', 'F')}·${item.medicineId.replace('MED_', '')}`,
      values: [item.currentStock, item.reorderPoint, item.netOrderQuantity],
    }));
  }, [summary.procurementPlan]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            Intelligent Procurement Planning
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
            Reorder Point (<span className="font-mono-tabular">ROP = dailyDemand × leadTime + safetyStock</span>), lead-time breach alerts, and net PO quantities.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-4 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-sm sm:flex sm:w-auto sm:items-center sm:gap-6 sm:px-5">
          <div>
            <div className="text-xs text-[#475569]">Lead-Time Breaches</div>
            <div className="font-mono-tabular text-lg font-bold text-[#B3261E]">
              {immediateCount}
            </div>
          </div>
          <div className="hidden h-8 w-px bg-[#E2E8F0] sm:block" aria-hidden="true" />
          <div>
            <div className="text-xs text-[#475569]">Est. Replenishment Spend</div>
            <div className="font-mono-tabular text-lg font-bold text-[#0F172A]">
              $
              {totalEstimatedSpend.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Stock vs Reorder Point Google Chart */}
      <AccessibleGoogleChart
        title="Highest-Priority Items: On-Hand Stock vs Reorder Point (ROP)"
        subtitle="Top 8 most urgent facility-medicine pairs ranked by lead-time exposure"
        ariaLabel="Column chart comparing current stock, Reorder Point, and recommended net order quantity for top 8 urgent facility-medicine pairs"
        chartType="bar"
        xAxisLabel="Facility · Medicine"
        yAxisLabel="Units"
        series={[
          { label: 'Current Stock', color: '#0B57D0' },
          { label: 'Reorder Point (ROP)', color: '#B3261E' },
          { label: 'Net Order Qty', color: '#146C2E' },
        ]}
        rows={chartRows}
      />

      {/* Procurement Recommendations */}
      <section
        aria-labelledby="procurement-plan-heading"
        className="rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5"
      >
        <h2
          id="procurement-plan-heading"
          className="mb-3 text-base font-bold text-[#0F172A] sm:text-lg"
        >
          Facility Replenishment &amp; Reorder Point Schedule
        </h2>

        {/* Stacked Mobile Cards (< 768px) */}
        <div className="space-y-3 md:hidden">
          {summary.procurementPlan.map((item) => (
            <article
              key={item.recordId}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {item.medicineCode} — {item.medicineName}
                  </h3>
                  <p className="text-xs text-[#475569]">{item.facilityName}</p>
                </div>
                <ProcurementUrgencyIndicator urgency={item.urgency} />
              </div>

              <dl className="mt-3 grid grid-cols-3 gap-2 rounded bg-white p-2.5 text-center text-xs">
                <div>
                  <dt className="text-[11px] text-[#475569]">Stock</dt>
                  <dd className="font-mono-tabular font-semibold text-[#0F172A]">
                    {item.currentStock}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#475569]">ROP</dt>
                  <dd className="font-mono-tabular font-semibold text-[#0F172A]">
                    {item.reorderPoint}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#475569]">Net Order</dt>
                  <dd className="font-mono-tabular font-bold text-[#0B57D0]">
                    {item.netOrderQuantity}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#475569]">Lead Time</dt>
                  <dd className="font-mono-tabular text-[#334155]">{item.leadTimeDays}d</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#475569]">Safety Stock</dt>
                  <dd className="font-mono-tabular text-[#334155]">{item.safetyStock}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#475569]">Est. Cost</dt>
                  <dd className="font-mono-tabular font-medium text-[#0F172A]">
                    ${item.estimatedCostUsd.toFixed(2)}
                  </dd>
                </div>
              </dl>

              <p className="mt-2.5 text-xs leading-relaxed text-[#334155]">
                {item.alertMessage}
              </p>
            </article>
          ))}
        </div>

        {/* Desktop Table (>= 768px) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="mb-3 text-left text-xs font-medium text-[#475569]">
              Procurement plan computing safety stock (7 days), Reorder Point (ROP), lead-time urgency alerts, and net order quantities.
            </caption>
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                <th scope="col" className="px-3 py-2.5">
                  Facility &amp; Medicine
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Stock
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Lead Time
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Safety Stock
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  ROP
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Net Order
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Est. Cost
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Urgency Alert
                </th>
              </tr>
            </thead>
            <tbody>
              {summary.procurementPlan.map((item) => (
                <tr
                  key={item.recordId}
                  className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                >
                  <td className="px-3 py-3">
                    <div className="font-medium text-[#0F172A]">
                      {item.medicineCode} — {item.medicineName}
                    </div>
                    <div className="text-xs text-[#475569]">{item.facilityName}</div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular text-[#0F172A]">
                    {item.currentStock}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular text-[#334155]">
                    {item.leadTimeDays}d
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular text-[#334155]">
                    {item.safetyStock}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-[#0F172A]">
                    {item.reorderPoint}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular font-bold text-[#0B57D0]">
                    {item.netOrderQuantity}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular text-[#334155]">
                    ${item.estimatedCostUsd.toFixed(2)}
                  </td>
                  <td className="px-3 py-3">
                    <ProcurementUrgencyIndicator urgency={item.urgency} />
                    <div className="mt-1 max-w-xs text-xs leading-snug text-[#475569]">
                      {item.alertMessage}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
