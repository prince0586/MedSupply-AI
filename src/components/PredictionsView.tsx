/**
 * @fileoverview Predictive Stockout Intelligence & FEFO Medicine Expiry Intelligence view
 * composing AccessibleGoogleChart, stockout matrix, and ExpiryAuditSection.
 */

import { useMemo, useState } from 'react';
import type { DashboardSummary } from '../types/supplyChain.ts';
import { AccessibleGoogleChart } from './AccessibleGoogleChart.tsx';
import { ExpiryAuditSection } from './ExpiryAuditSection.tsx';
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

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="mb-3 text-left text-xs font-medium text-[#475569]">
              All 18 facility-medicine pairs ranked by shortest Days of Cover using EWMA + dampened linear trend burn rates.
            </caption>
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                <th scope="col" className="px-3 py-2.5">Facility</th>
                <th scope="col" className="px-3 py-2.5">Medicine</th>
                <th scope="col" className="px-3 py-2.5 text-right">Stock</th>
                <th scope="col" className="px-3 py-2.5 text-right">EWMA Burn/d</th>
                <th scope="col" className="px-3 py-2.5 text-right">Days of Cover</th>
                <th scope="col" className="px-3 py-2.5">Predicted Stockout</th>
                <th scope="col" className="px-3 py-2.5">Risk Tier</th>
              </tr>
            </thead>
            <tbody>
              {summary.forecasts.map((f) => (
                <tr
                  key={f.recordId}
                  className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                >
                  <td className="px-3 py-2.5 font-medium text-[#0F172A]">{f.facilityName}</td>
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

      <ExpiryAuditSection expiryAudits={summary.expiryAudits} />
    </div>
  );
}
