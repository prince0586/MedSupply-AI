/**
 * @fileoverview FEFO Medicine Expiry Intelligence section (<= 30 days) with stacked mobile cards
 * and accessible desktop table.
 */

import type { ExpiryAuditItem } from '../types/supplyChain.ts';

interface ExpiryAuditSectionProps {
  expiryAudits: readonly ExpiryAuditItem[];
}

export function ExpiryAuditSection({ expiryAudits }: ExpiryAuditSectionProps) {
  return (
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

      {expiryAudits.length === 0 ? (
        <div className="rounded-lg border border-[#A8DAB5] bg-[#E6F4EA] p-4 text-sm text-[#0F5123]">
          No batches are expiring within the next 30 days across all facilities.
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {expiryAudits.map((exp) => (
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
                {expiryAudits.map((exp) => (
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
                      <div className="text-xs font-normal text-[#475569]">{exp.expiryDate}</div>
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
  );
}
