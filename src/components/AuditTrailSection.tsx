/**
 * @fileoverview Operational Audit Trail section displaying immutable transfer, inventory,
 * and simulation actions in stacked mobile cards and an accessible desktop table.
 */

import type { AuditLogEntry } from '../types/supplyChain.ts';

interface AuditTrailSectionProps {
  auditLogs: readonly AuditLogEntry[];
}

export function AuditTrailSection({ auditLogs }: AuditTrailSectionProps) {
  return (
    <section
      aria-labelledby="audit-log-heading"
      className="rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5"
    >
      <h2
        id="audit-log-heading"
        className="mb-3 text-base font-bold text-[#0F172A] sm:text-lg"
      >
        Operational Audit Trail
      </h2>

      <div className="space-y-2.5 md:hidden">
        {auditLogs.map((log) => (
          <div
            key={log.id}
            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-mono-tabular font-semibold text-[#0B57D0]">
                {log.action}
              </span>
              <span className="font-mono-tabular text-[#475569]">
                {log.timestamp.replace('T', ' ').slice(0, 19)}
              </span>
            </div>
            <div className="mt-1 font-medium text-[#0F172A]">
              {log.actorName} · {log.actorRole}
            </div>
            <p className="mt-1 leading-relaxed text-[#334155]">{log.summary}</p>
          </div>
        ))}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="mb-3 text-left text-xs font-medium text-[#475569]">
            Immutable audit history of approved/rejected transfers, stock edits, and simulations.
          </caption>
          <thead>
            <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
              <th scope="col" className="px-3 py-2">
                Timestamp (UTC)
              </th>
              <th scope="col" className="px-3 py-2">
                Actor &amp; Role
              </th>
              <th scope="col" className="px-3 py-2">
                Action
              </th>
              <th scope="col" className="px-3 py-2">
                Summary
              </th>
            </tr>
          </thead>
          <tbody>
            {auditLogs.map((log) => (
              <tr
                key={log.id}
                className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
              >
                <td className="px-3 py-2 font-mono-tabular text-xs text-[#475569] whitespace-nowrap">
                  {log.timestamp.replace('T', ' ').slice(0, 19)}
                </td>
                <td className="px-3 py-2 text-xs text-[#0F172A] whitespace-nowrap">
                  {log.actorName} · {log.actorRole}
                </td>
                <td className="px-3 py-2 font-mono-tabular text-xs font-medium text-[#0B57D0] whitespace-nowrap">
                  {log.action}
                </td>
                <td className="px-3 py-2 text-xs text-[#334155]">{log.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
