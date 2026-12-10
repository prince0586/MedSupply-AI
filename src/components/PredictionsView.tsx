/**
 * @fileoverview Predictive Stockout Intelligence & FEFO Medicine Expiry Intelligence view
 * with responsive depletion chart and stacked mobile cards below 768px.
 */

import { useMemo, useState } from 'react';
import type { DashboardSummary } from '../types/supplyChain.ts';
import { AccessibleGoogleChart } from './AccessibleGoogleChart.tsx';
import { RiskIndicator } from './RiskBadge.tsx';

interface PredictionsViewProps {
  summary: DashboardSummary;
}

export function PredictionsView({ summary }: PredictionsViewProps) {
  const defaultId =
    summary.forecasts.find((f) => f.recordId === 'FAC_A__MED_X')?.recordId ??
    summary.forecasts[0]?.recordId ??
    '';
  const [selectedId, setSelectedId] = useState(defaultId);

  const selectedForecast = useMemo(
    () => summary.forecasts.find((f) => f.recordId === selectedId) ?? summary.forecasts[0],
    [summary.forecasts, selectedId],
  );

  const depletionRows = useMemo(() => {
    if (!selectedForecast) return [];
    return selectedForecast.depletionSeries.map((pt) => ({
      category: pt.date.slice(5),
      values: [pt.projectedStock, pt.safetyThreshold],
    }));
  }, [selectedForecast]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
          Stockout Predictions &amp; FEFO Expiry Audit
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
          EWMA + trend burn-rate forecasting paired with First-Expired, First-Out (FEFO) wastage auditing.
        </p>
      </div>

      {/* Interactive 14-Day Depletion Chart */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <label
            htmlFor="predictions-target-select"
            className="text-sm font-semibold text-[#0F172A]"
          >
            Select facility-medicine depletion curve
          </label>
          <select
            id="predictions-target-select"
            value={selectedForecast?.recordId ?? ''}
            onChange={(e) => setSelectedId(e.target.value)}
            className="min-h-[44px] w-full max-w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] sm:w-auto sm:max-w-md"
          >
            {summary.forecasts.map((f) => (
              <option key={f.recordId} value={f.recordId}>
                {f.facilityName} · {f.medicineCode} ({f.medicineName}) — {f.daysOfCover}d cover
              </option>
            ))}
          </select>
        </div>

        {selectedForecast && (
          <AccessibleGoogleChart
            title={`14-Day Depletion Forecast: ${selectedForecast.medicineCode} (${selectedForecast.medicineName}) at ${selectedForecast.facilityName}`}
            subtitle={`EWMA burn: ${selectedForecast.ewmaBurnRate}/d · Projected burn: ${selectedForecast.projectedDailyBurn}/d · Predicted stockout: ${selectedForecast.predictedStockoutDate ?? 'Beyond 365 days'}`}
            ariaLabel={`14-day stockout depletion chart for ${selectedForecast.medicineName} at ${selectedForecast.facilityName}`}
            chartType="line"
            xAxisLabel="Calendar Date (MM-DD)"
            yAxisLabel={`Remaining Stock (${selectedForecast.unit})`}
            series={[
              { label: 'Projected Stock', color: '#0B57D0' },
              { label: '7-Day Safety Stock', color: '#B3261E', dashed: true },
            ]}
            rows={depletionRows}
          />
        )}
      </div>

      {/* Module 1: Predictive Stockout Intelligence Matrix */}
      <section
        aria-labelledby="stockout-table-heading"
        className="rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5"
      >
        <h2
          id="stockout-table-heading"
          className="mb-3 text-base font-bold text-[#0F172A] sm:text-lg"
        >
          Predictive Stockout Intelligence Matrix
        </h2>

        {/* Stacked Mobile Cards (< 768px) */}
        <div className="space-y-2.5 md:hidden">
          {summary.forecasts.map((f) => (
            <button
              key={f.recordId}
              type="button"
              onClick={() => setSelectedId(f.recordId)}
              className={`flex min-h-[44px] w-full flex-col gap-2 rounded-lg border p-3 text-left ${
                selectedForecast?.recordId === f.recordId
                  ? 'border-[#0B57D0] bg-[#F8FAFC]'
                  : 'border-[#E2E8F0] bg-white'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0B57D0]">
                    {f.medicineCode} — {f.medicineName}
                  </div>
                  <div className="text-xs text-[#475569]">{f.facilityName}</div>
                </div>
                <RiskIndicator tier={f.riskTier} compact />
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-2 text-xs">
                <div>
                  <span className="block text-[#475569]">Stock</span>
                  <span className="font-mono-tabular font-semibold text-[#0F172A]">
                    {f.currentStock} {f.unit}
                  </span>
                </div>
                <div>
                  <span className="block text-[#475569]">Burn/d</span>
                  <span className="font-mono-tabular font-medium text-[#334155]">
                    {f.projectedDailyBurn.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="block text-[#475569]">Cover</span>
                  <span className="font-mono-tabular font-bold text-[#0F172A]">
                    {f.daysOfCover}d
                  </span>
                </div>
              </div>
              <div className="text-xs text-[#475569]">
                Stockout date:{' '}
                <span className="font-mono-tabular font-medium text-[#0F172A]">
                  {f.predictedStockoutDate ?? 'Safe (>365d)'}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Desktop Table (>= 768px) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="mb-3 text-left text-xs font-medium text-[#475569]">
              All 18 facility-medicine pairs ranked by shortest Days of Cover using EWMA + dampened linear trend burn rates.
            </caption>
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                <th scope="col" className="px-3 py-2.5">
                  Facility
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Medicine
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Stock
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  EWMA Burn/d
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Days of Cover
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Predicted Stockout
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Risk Tier
                </th>
              </tr>
            </thead>
            <tbody>
              {summary.forecasts.map((f) => (
                <tr
                  key={f.recordId}
                  className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                >
                  <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                    {f.facilityName}
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedId(f.recordId)}
                      className="text-left font-medium text-[#0B57D0] hover:underline"
                    >
                      {f.medicineCode} — {f.medicineName}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-tabular text-[#0F172A]">
                    {f.currentStock} {f.unit}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-tabular text-[#334155]">
                    {f.projectedDailyBurn.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-tabular font-semibold text-[#0F172A]">
                    {f.daysOfCover}d
                  </td>
                  <td className="px-3 py-2.5 font-mono-tabular text-xs text-[#334155]">
                    {f.predictedStockoutDate ?? 'Safe (>365d)'}
                  </td>
                  <td className="px-3 py-2.5">
                    <RiskIndicator tier={f.riskTier} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Module 2: Medicine Expiry Intelligence (FEFO <= 30 days) */}
      <section
        aria-labelledby="expiry-audit-heading"
        className="rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5"
      >
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2
            id="expiry-audit-heading"
            className="text-base font-bold text-[#0F172A] sm:text-lg"
          >
            FEFO Medicine Expiry Intelligence (&lt;= 30 Days)
          </h2>
          <p className="text-xs font-medium text-[#475569]">
            Formula: max(0, batchQty - dailyBurn × daysToExpiry)
          </p>
        </div>

        {summary.expiryAudits.length === 0 ? (
          <div className="rounded-lg border border-[#A8DAB5] bg-[#E6F4EA] p-4 text-sm text-[#0F5123]">
            No batches are expiring within the next 30 days across all facilities.
          </div>
        ) : (
          <>
            {/* Stacked Mobile Expiry Cards (< 768px) */}
            <div className="space-y-3 md:hidden">
              {summary.expiryAudits.map((exp) => (
                <article
                  key={`${exp.facilityId}-${exp.batchId}`}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0F172A]">
                        {exp.medicineCode} — {exp.medicineName}
                      </div>
                      <div className="text-xs text-[#475569]">
                        {exp.facilityName} · Batch{' '}
                        <span className="font-mono-tabular font-semibold">{exp.batchId}</span>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-xs font-bold text-[#92400E]">
                      Expires in {exp.daysToExpiry}d
                    </span>
                  </div>

                  <dl className="mt-2.5 grid grid-cols-3 gap-2 rounded bg-white p-2 text-center text-xs">
                    <div>
                      <dt className="text-[#475569]">Batch Qty</dt>
                      <dd className="font-mono-tabular font-semibold text-[#0F172A]">
                        {exp.quantity}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#475569]">Wastage</dt>
                      <dd
                        className={`font-mono-tabular font-bold ${
                          exp.projectedWastage > 0 ? 'text-[#B3261E]' : 'text-[#146C2E]'
                        }`}
                      >
                        {exp.projectedWastage}u
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#475569]">Exposure</dt>
                      <dd className="font-mono-tabular font-semibold text-[#0F172A]">
                        ${exp.wastageValueUsd.toFixed(2)}
                      </dd>
                    </div>
                  </dl>

                  <p className="mt-2.5 text-xs leading-relaxed text-[#334155]">
                    <strong className="text-[#0F172A]">Action: </strong>
                    {exp.recommendedAction}
                  </p>
                </article>
              ))}
            </div>

            {/* Desktop Expiry Table (>= 768px) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="mb-3 text-left text-xs font-medium text-[#475569]">
                  Batches expiring within 30 days showing FEFO local consumption capacity, projected wastage units, cost exposure, and prevention actions.
                </caption>
                <thead>
                  <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                    <th scope="col" className="px-3 py-2.5">
                      Batch / Facility
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Medicine
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Batch Qty
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Expires In
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Projected Wastage
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Recommended Wastage-Prevention Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {summary.expiryAudits.map((exp) => (
                    <tr
                      key={`${exp.facilityId}-${exp.batchId}`}
                      className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                    >
                      <td className="px-3 py-3">
                        <div className="font-mono-tabular font-semibold text-[#0F172A]">
                          {exp.batchId}
                        </div>
                        <div className="text-xs text-[#475569]">{exp.facilityName}</div>
                      </td>
                      <td className="px-3 py-3 font-medium text-[#0F172A]">
                        {exp.medicineCode} — {exp.medicineName}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-[#0F172A]">
                        {exp.quantity}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-[#92400E]">
                        {exp.daysToExpiry}d
                        <div className="text-xs font-normal text-[#475569]">
                          {exp.expiryDate}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular">
                        <span
                          className={`font-semibold ${
                            exp.projectedWastage > 0 ? 'text-[#B3261E]' : 'text-[#146C2E]'
                          }`}
                        >
                          {exp.projectedWastage} units
                        </span>
                        <div className="text-xs text-[#475569]">
                          ${exp.wastageValueUsd.toFixed(2)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs leading-relaxed text-[#334155]">
                        {exp.recommendedAction}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
