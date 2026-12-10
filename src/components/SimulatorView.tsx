/**
 * @fileoverview Interactive What-If Simulator view allowing demand surge stress testing,
 * targeted facility stock edits, stacked mobile outcome cards, and one-click Reset Simulation.
 */

import { useState } from 'react';
import { MAX_INVENTORY_UNITS } from '../config/constants.ts';
import type { DashboardSummary } from '../types/supplyChain.ts';
import { RiskIndicator } from './RiskBadge.tsx';

interface SimulatorViewProps {
  summary: DashboardSummary;
  busy: boolean;
  onApplyDemandMultiplier: (multiplier: number) => Promise<void>;
  onUpdateStock: (recordId: string, newTotalUnits: number) => Promise<void>;
  onResetSimulation: () => Promise<void>;
}

export function SimulatorView({
  summary,
  busy,
  onApplyDemandMultiplier,
  onUpdateStock,
  onResetSimulation,
}: SimulatorViewProps) {
  const [sliderValue, setSliderValue] = useState<number>(summary.demandMultiplier);
  const [selectedRecordId, setSelectedRecordId] = useState<string>(
    summary.forecasts[0]?.recordId ?? 'FAC_A__MED_X',
  );
  const [stockInput, setStockInput] = useState<string>(
    String(summary.forecasts[0]?.currentStock ?? 5),
  );

  const handleRecordChange = (recordId: string): void => {
    setSelectedRecordId(recordId);
    const match = summary.forecasts.find((f) => f.recordId === recordId);
    if (match) {
      setStockInput(String(match.currentStock));
    }
  };

  const handleDemandSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void onApplyDemandMultiplier(sliderValue);
  };

  const handleStockSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const numeric = Number(stockInput);
    if (!Number.isFinite(numeric)) return;
    void onUpdateStock(selectedRecordId, numeric);
  };

  const handleReset = async (): Promise<void> => {
    setSliderValue(1.0);
    await onResetSimulation();
    setSelectedRecordId('FAC_A__MED_X');
    setStockInput('5');
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            What-If Supply Chain Simulator
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
            Stress-test outbreak demand surges, adjust facility stock quantities, and inspect real-time recalculations across forecasting, expiry, transfers, and procurement.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleReset()}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#B3261E] bg-[#FCE8E6] px-4 py-2 text-sm font-medium text-[#8C1D18] hover:bg-[#F9DEDC] disabled:opacity-60 whitespace-nowrap shrink-0 sm:w-auto"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            restart_alt
          </span>
          <span>Reset Simulation</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2">
        {/* Demand Surge Slider Card */}
        <section
          aria-labelledby="demand-surge-heading"
          className="min-w-0 rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-6"
        >
          <h2 id="demand-surge-heading" className="text-base font-bold text-[#0F172A]">
            Regional Demand Surge Stress Test
          </h2>
          <p id="demand-surge-help" className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
            Scale daily consumption burn rates across all 3 facilities to model seasonal outbreaks or sudden emergency influxes.
          </p>

          <form onSubmit={handleDemandSubmit} className="mt-4 space-y-4 sm:mt-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="demand-surge-slider"
                  className="text-sm font-semibold text-[#0F172A]"
                >
                  Demand Surge Multiplier
                </label>
                <span className="font-mono-tabular text-lg font-bold text-[#0B57D0]">
                  {sliderValue.toFixed(2)}x
                </span>
              </div>
              <input
                id="demand-surge-slider"
                type="range"
                aria-describedby="demand-surge-help"
                min={0.5}
                max={3.0}
                step={0.1}
                value={sliderValue}
                onChange={(e) => setSliderValue(Number(e.target.value))}
                className="mt-2 h-2.5 w-full cursor-pointer accent-[#0B57D0]"
              />
              <div className="mt-1 flex justify-between font-mono-tabular text-[11px] text-[#475569] sm:text-xs">
                <span>0.5x</span>
                <span>1.0x Base</span>
                <span>2.0x Surge</span>
                <span>3.0x</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {[1.0, 1.5, 2.0, 2.5].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSliderValue(preset)}
                  className="min-h-[44px] rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#E2E8F0]"
                >
                  {preset.toFixed(1)}x Preset
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B57D0] px-4 py-2 text-sm font-medium text-white hover:bg-[#0842A0] disabled:opacity-60 sm:w-auto"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                play_arrow
              </span>
              <span>Apply Demand Surge</span>
            </button>
          </form>
        </section>

        {/* Direct Stock Edit Card */}
        <section
          aria-labelledby="stock-override-heading"
          className="min-w-0 rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-6"
        >
          <h2 id="stock-override-heading" className="text-base font-bold text-[#0F172A]">
            Facility Stock Override
          </h2>
          <p id="stock-override-help" className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
            Simulate incoming supplier deliveries, damaged cold-chain batches, or sudden local depletions. Negative values are rejected by server Zod validation (HTTP 422).
          </p>

          <form onSubmit={handleStockSubmit} className="mt-4 space-y-4 sm:mt-5">
            <div className="min-w-0">
              <label
                htmlFor="sim-record-select"
                className="block text-sm font-semibold text-[#0F172A]"
              >
                Facility &amp; Medicine Pair
              </label>
              <select
                id="sim-record-select"
                value={selectedRecordId}
                onChange={(e) => handleRecordChange(e.target.value)}
                className="mt-1 min-h-[44px] w-full max-w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                {summary.forecasts.map((f) => (
                  <option key={f.recordId} value={f.recordId}>
                    {f.facilityName} — {f.medicineCode} ({f.medicineName}) [Current: {f.currentStock}]
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sim-stock-units"
                className="block text-sm font-semibold text-[#0F172A]"
              >
                Simulated Total On-Hand Units
              </label>
              <input
                id="sim-stock-units"
                type="number"
                aria-describedby="stock-override-help"
                min={0}
                max={MAX_INVENTORY_UNITS}
                step="1"
                value={stockInput}
                onChange={(e) => setStockInput(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono-tabular text-sm text-[#0F172A]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B57D0] px-4 py-2 text-sm font-medium text-white hover:bg-[#0842A0] disabled:opacity-60 sm:w-auto"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                inventory
              </span>
              <span>Update Simulated Stock</span>
            </button>
          </form>
        </section>
      </div>

      {/* Live Simulated Impact Snapshot */}
      <section
        aria-labelledby="simulation-results-heading"
        className="rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5"
      >
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2
            id="simulation-results-heading"
            className="text-base font-bold text-[#0F172A] sm:text-lg"
          >
            Live Simulated Risk Outcomes
          </h2>
          <span className="text-xs text-[#475569]">
            Multiplier:{' '}
            <strong className="font-mono-tabular text-[#0F172A]">
              {summary.demandMultiplier.toFixed(2)}x
            </strong>
            {' · '}
            At Risk (&lt;=7d):{' '}
            <strong className="font-mono-tabular text-[#B3261E]">
              {summary.kpis.atRiskUnder7Days}
            </strong>
            {' · '}
            Transfers:{' '}
            <strong className="font-mono-tabular text-[#146C2E]">
              {summary.kpis.suggestedTransfersCount}
            </strong>
          </span>
        </div>

        {/* Stacked Mobile Outcome Cards (< 768px) */}
        <div className="space-y-2.5 md:hidden">
          {summary.forecasts.slice(0, 10).map((f) => (
            <div
              key={f.recordId}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0F172A]">
                    {f.medicineCode} — {f.medicineName}
                  </div>
                  <div className="text-xs text-[#475569]">{f.facilityName}</div>
                </div>
                <RiskIndicator tier={f.riskTier} compact />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-2 text-xs">
                <div>
                  <span className="block text-[#475569]">Stock</span>
                  <span className="font-mono-tabular font-semibold text-[#0F172A]">
                    {f.currentStock}
                  </span>
                </div>
                <div>
                  <span className="block text-[#475569]">Sim Burn/d</span>
                  <span className="font-mono-tabular text-[#334155]">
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
            </div>
          ))}
        </div>

        {/* Desktop Table (>= 768px) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Simulated Days of Cover and risk tier across facilities under current What-If parameters
            </caption>
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                <th scope="col" className="px-3 py-2">
                  Facility
                </th>
                <th scope="col" className="px-3 py-2">
                  Medicine
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Stock
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Simulated Burn/d
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Days of Cover
                </th>
                <th scope="col" className="px-3 py-2">
                  Risk Tier
                </th>
              </tr>
            </thead>
            <tbody>
              {summary.forecasts.slice(0, 10).map((f) => (
                <tr
                  key={f.recordId}
                  className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                >
                  <td className="px-3 py-2 font-medium text-[#0F172A]">
                    {f.facilityName}
                  </td>
                  <td className="px-3 py-2 text-[#334155]">
                    {f.medicineCode} — {f.medicineName}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-tabular text-[#0F172A]">
                    {f.currentStock}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-tabular text-[#334155]">
                    {f.projectedDailyBurn.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-tabular font-semibold text-[#0F172A]">
                    {f.daysOfCover}d
                  </td>
                  <td className="px-3 py-2">
                    <RiskIndicator tier={f.riskTier} compact />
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
