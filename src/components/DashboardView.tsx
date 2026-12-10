/**
 * @fileoverview Executive Dashboard view with mobile 2x2 KPI grid, AI Decision Intelligence,
 * responsive 14-day depletion Google Chart (with View Data Table toggle), and stacked mobile
 * critical watchlist cards.
 */

import { useMemo, useState } from 'react';
import type {
  DashboardSummary,
  DecisionIntelligenceResponse,
} from '../types/supplyChain.ts';
import { AccessibleGoogleChart } from './AccessibleGoogleChart.tsx';
import { DecisionBriefingPanel } from './DecisionBriefingPanel.tsx';
import { RiskIndicator } from './RiskBadge.tsx';

interface DashboardViewProps {
  summary: DashboardSummary;
  briefing: DecisionIntelligenceResponse | null;
  briefingLoading: boolean;
  onRefreshBriefing: (focusQuery?: string, forceRefresh?: boolean) => Promise<void>;
  onNavigate: (
    tab:
      | 'dashboard'
      | 'inventory'
      | 'predictions'
      | 'redistribution'
      | 'procurement'
      | 'simulator',
  ) => void;
}

export function DashboardView({
  summary,
  briefing,
  briefingLoading,
  onRefreshBriefing,
  onNavigate,
}: DashboardViewProps) {
  const defaultRecordId =
    summary.forecasts.find((f) => f.recordId === 'FAC_A__MED_X')?.recordId ??
    summary.forecasts[0]?.recordId ??
    '';
  const [selectedRecordId, setSelectedRecordId] = useState<string>(defaultRecordId);

  const selectedForecast = useMemo(() => {
    return (
      summary.forecasts.find((f) => f.recordId === selectedRecordId) ??
      summary.forecasts[0]
    );
  }, [summary.forecasts, selectedRecordId]);

  const depletionRows = useMemo(() => {
    if (!selectedForecast) return [];
    return selectedForecast.depletionSeries.map((pt) => ({
      category: `Day ${pt.day}`,
      values: [pt.projectedStock, pt.safetyThreshold],
    }));
  }, [selectedForecast]);

  const criticalForecasts = useMemo(
    () => summary.forecasts.filter((f) => f.riskTier === 'CRITICAL'),
    [summary.forecasts],
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            Regional Medicine Supply Dashboard
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
            Baseline: <span className="font-mono-tabular">{summary.referenceDate}</span>
            {' · '}
            Demand:{' '}
            <span className="font-mono-tabular">{summary.demandMultiplier.toFixed(2)}x</span>
            {' · '}
            {summary.facilities.length} facilities
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('simulator')}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0 sm:w-auto"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            tune
          </span>
          <span>Open What-If Simulator</span>
        </button>
      </div>

      {/* 4 Primary KPI Cards: 2x2 grid on phones, 4-col on xl */}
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
              {summary.kpis.totalMedicinesTracked}
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              {summary.kpis.totalFacilityMedicinePairs} active pairs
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
              {summary.kpis.atRiskUnder7Days}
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
              {summary.kpis.expiringSoonUnder30Days}
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              <span className="font-mono-tabular">{summary.kpis.projectedWastageUnits}</span>{' '}
              units at risk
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
              {summary.kpis.suggestedTransfersCount}
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              <span className="font-mono-tabular">{summary.kpis.pendingTransfersCount}</span>{' '}
              pending approval
            </p>
          </div>
        </div>
      </section>

      {/* AI Decision Intelligence Panel */}
      <DecisionBriefingPanel
        briefing={briefing}
        loading={briefingLoading}
        onRefresh={onRefreshBriefing}
        onJumpToTransfers={() => onNavigate('redistribution')}
      />

      {/* 14-Day Depletion Chart + Critical Stockout Watchlist */}
      <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-12">
        <div className="min-w-0 space-y-3 xl:col-span-7">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label
              htmlFor="dashboard-forecast-select"
              className="text-sm font-semibold text-[#0F172A]"
            >
              14-Day Depletion Trajectory Target
            </label>
            <select
              id="dashboard-forecast-select"
              value={selectedForecast?.recordId ?? ''}
              onChange={(e) => setSelectedRecordId(e.target.value)}
              className="min-h-[44px] w-full max-w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] sm:w-auto sm:max-w-md"
            >
              {summary.forecasts.map((f) => (
                <option key={f.recordId} value={f.recordId}>
                  {f.facilityName} — {f.medicineCode} ({f.medicineName}) [{f.daysOfCover}d]
                </option>
              ))}
            </select>
          </div>

          {selectedForecast && (
            <AccessibleGoogleChart
              title={`14-Day Stockout Depletion: ${selectedForecast.medicineCode} (${selectedForecast.medicineName})`}
              subtitle={`${selectedForecast.facilityName} · Stock: ${selectedForecast.currentStock} ${selectedForecast.unit} · Daily burn: ${selectedForecast.projectedDailyBurn}/day · Days of Cover: ${selectedForecast.daysOfCover}d`}
              ariaLabel={`14-day projected inventory depletion curve for ${selectedForecast.medicineName} at ${selectedForecast.facilityName} showing ${selectedForecast.daysOfCover} days of cover`}
              chartType="line"
              xAxisLabel="Forecast Horizon"
              yAxisLabel={`Units (${selectedForecast.unit})`}
              series={[
                { label: 'Projected Stock', color: '#0B57D0' },
                { label: '7-Day Safety Threshold', color: '#B3261E', dashed: true },
              ]}
              rows={depletionRows}
            />
          )}
        </div>

        <section
          aria-labelledby="critical-alerts-heading"
          className="min-w-0 rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5 xl:col-span-5"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="critical-alerts-heading" className="text-base font-bold text-[#0F172A]">
              Critical Stockout Watchlist (&lt;= 7d)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('predictions')}
              className="min-h-[44px] px-1 text-xs font-medium text-[#0B57D0] underline hover:text-[#0842A0] whitespace-nowrap"
            >
              View All
            </button>
          </div>

          {criticalForecasts.length === 0 ? (
            <div className="rounded-lg border border-[#A8DAB5] bg-[#E6F4EA] p-4 text-sm text-[#0F5123]">
              No facilities are currently below the 7-day critical stockout threshold.
            </div>
          ) : (
            <>
              {/* Stacked Mobile Cards (< 768px) */}
              <div className="space-y-2.5 md:hidden">
                {criticalForecasts.map((item) => (
                  <button
                    key={item.recordId}
                    type="button"
                    onClick={() => setSelectedRecordId(item.recordId)}
                    className="flex min-h-[44px] w-full flex-col gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-left hover:border-[#0B57D0]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {item.medicineCode} · {item.medicineName}
                        </div>
                        <div className="text-xs text-[#475569]">{item.facilityName}</div>
                      </div>
                      <RiskIndicator tier={item.riskTier} compact />
                    </div>
                    <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2 text-xs">
                      <span className="text-[#475569]">
                        Stock:{' '}
                        <strong className="font-mono-tabular text-[#0F172A]">
                          {item.currentStock} {item.unit}
                        </strong>
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#B3261E]">
                        {item.daysOfCover}d cover
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Desktop Table (>= 768px) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <caption className="sr-only">
                    Facility-medicine pairs at critical risk of stockout within 7 days
                  </caption>
                  <thead>
                    <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                      <th scope="col" className="px-2.5 py-2">
                        Facility / Medicine
                      </th>
                      <th scope="col" className="px-2.5 py-2 text-right">
                        Stock
                      </th>
                      <th scope="col" className="px-2.5 py-2 text-right">
                        Cover
                      </th>
                      <th scope="col" className="px-2.5 py-2">
                        Risk
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {criticalForecasts.map((item) => (
                      <tr
                        key={item.recordId}
                        className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                      >
                        <td className="px-2.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedRecordId(item.recordId)}
                            className="text-left font-medium text-[#0F172A] hover:text-[#0B57D0] hover:underline"
                          >
                            {item.medicineCode} · {item.medicineName}
                          </button>
                          <div className="text-xs text-[#475569]">{item.facilityName}</div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono-tabular text-[#0F172A]">
                          {item.currentStock}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono-tabular font-semibold text-[#B3261E]">
                          {item.daysOfCover}d
                        </td>
                        <td className="px-2.5 py-2.5">
                          <RiskIndicator tier={item.riskTier} compact />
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
    </div>
  );
}
