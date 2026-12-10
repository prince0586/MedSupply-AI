/**
 * @fileoverview AI Decision Intelligence panel consuming /api/v1/ai/decision-briefing
 * (server-side Gemini 4 Hydrogen with deterministic fallback and TTL hash cache),
 * with stacked mobile facility cards and 44px touch targets.
 */

import { useState } from 'react';
import type { DecisionIntelligenceResponse } from '../types/supplyChain.ts';
import { RiskIndicator } from './RiskBadge.tsx';

interface DecisionBriefingPanelProps {
  briefing: DecisionIntelligenceResponse | null;
  loading: boolean;
  onRefresh: (focusQuery?: string, forceRefresh?: boolean) => Promise<void>;
  onJumpToTransfers: () => void;
}

export function DecisionBriefingPanel({
  briefing,
  loading,
  onRefresh,
  onJumpToTransfers,
}: DecisionBriefingPanelProps) {
  const [focusQuery, setFocusQuery] = useState('');

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void onRefresh(focusQuery, true);
  };

  return (
    <section
      aria-labelledby="decision-intelligence-heading"
      className="min-w-0 max-w-full rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-6"
    >
      <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2
            id="decision-intelligence-heading"
            className="text-base font-bold text-[#0F172A] sm:text-lg"
          >
            AI Decision Intelligence Briefing
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
            Grounded root-cause synthesis, affected clinic summary, and fastest risk-reduction action
            {briefing && (
              <>
                {' · '}
                <span>
                  Engine:{' '}
                  {briefing.source === 'gemini-4-hydrogen'
                    ? 'Gemini 4 Hydrogen'
                    : 'Deterministic Grounded Engine'}
                </span>
                {briefing.cached ? ' · Cached' : ''}
              </>
            )}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex w-full flex-col gap-2 sm:flex-row sm:items-end lg:w-auto"
        >
          <div className="w-full sm:w-56">
            <label
              htmlFor="ai-focus-input"
              className="block text-xs font-medium text-[#334155]"
            >
              Optional focus filter
            </label>
            <input
              id="ai-focus-input"
              type="text"
              aria-describedby="ai-focus-help"
              value={focusQuery}
              onChange={(e) => setFocusQuery(e.target.value)}
              maxLength={200}
              placeholder="e.g. Epinephrine at Facility A"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B]"
            />
            <span id="ai-focus-help" className="sr-only">
              Enter an optional medicine or clinic name to focus the risk summary without altering underlying calculations.
            </span>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B57D0] px-4 py-2 text-sm font-medium text-white hover:bg-[#0842A0] disabled:opacity-60 whitespace-nowrap shrink-0 sm:w-auto"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {loading ? 'hourglass_top' : 'auto_awesome'}
            </span>
            <span>{loading ? 'Analyzing...' : 'Refresh Briefing'}</span>
          </button>
        </form>
      </div>

      {briefing?.fallbackNotice && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-xs leading-relaxed text-[#334155]"
        >
          {briefing.fallbackNotice}
        </div>
      )}

      {loading && !briefing ? (
        <div className="mt-5 space-y-3" aria-busy="true">
          <div className="h-5 w-2/3 rounded bg-[#E2E8F0]" />
          <div className="h-16 w-full rounded bg-[#F1F5F9]" />
          <div className="h-24 w-full rounded bg-[#F1F5F9]" />
        </div>
      ) : briefing ? (
        <div className="mt-5 space-y-5 sm:space-y-6">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] sm:text-base">
              {briefing.headline}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#334155]">
              <strong className="font-semibold text-[#0F172A]">Why Risk Occurs: </strong>
              {briefing.whyRiskOccurs}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-7">
              <h4 className="mb-2.5 text-sm font-bold text-[#0F172A]">
                Affected Facilities Breakdown
              </h4>

              {/* Mobile Stacked Facility Cards (< 768px) */}
              <div className="space-y-2.5 md:hidden">
                {briefing.affectedFacilities.map((fac) => (
                  <div
                    key={fac.facilityId}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {fac.facilityName}
                      </span>
                      <RiskIndicator tier={fac.urgency} compact />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
                      {fac.riskSummary}
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= 768px) */}
              <div className="hidden overflow-x-auto rounded-lg border border-[#E2E8F0] md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <caption className="sr-only">
                    Facilities impacted by current medicine stockout or expiry risks
                  </caption>
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                      <th scope="col" className="px-3 py-2">
                        Facility
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Urgency
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Operational Impact
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {briefing.affectedFacilities.map((fac) => (
                      <tr
                        key={fac.facilityId}
                        className="border-b border-[#E2E8F0] last:border-b-0"
                      >
                        <td className="px-3 py-2.5 font-medium text-[#0F172A] whitespace-nowrap">
                          {fac.facilityName}
                        </td>
                        <td className="px-3 py-2.5">
                          <RiskIndicator tier={fac.urgency} compact />
                        </td>
                        <td className="px-3 py-2.5 text-xs leading-relaxed text-[#334155]">
                          {fac.riskSummary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold text-[#0B57D0]">
                  Fastest Risk-Reduction Action · Impact in{' '}
                  <span className="font-mono-tabular">
                    {briefing.fastestRiskReductionAction.timeToImpactDays}d
                  </span>
                </p>
                <h4 className="mt-1.5 text-sm font-bold text-[#0F172A]">
                  {briefing.fastestRiskReductionAction.actionTitle}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
                  {briefing.fastestRiskReductionAction.description}
                </p>
                <p className="mt-2.5 rounded border border-[#A8DAB5] bg-[#E6F4EA] px-3 py-2 text-xs font-medium text-[#0F5123]">
                  Quantified Impact: {briefing.fastestRiskReductionAction.quantifiedImpact}
                </p>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={onJumpToTransfers}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B57D0] px-4 py-2 text-xs font-medium text-white hover:bg-[#0842A0]"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    local_shipping
                  </span>
                  <span>Review &amp; Approve Transfer Proposals</span>
                </button>
              </div>
            </div>
          </div>

          {briefing.actionChecklist.length > 0 && (
            <div>
              <h4 className="mb-2 text-sm font-bold text-[#0F172A]">
                Prioritized Clinical Supply Checklist
              </h4>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-[#334155]">
                {briefing.actionChecklist.map((step, index) => (
                  <li key={`${index}-${step.slice(0, 24)}`} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-4 text-sm text-[#475569]">
          Select Refresh Briefing to generate a grounded supply-chain risk analysis.
        </p>
      )}
    </section>
  );
}
