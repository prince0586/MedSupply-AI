/**
 * @fileoverview Stacked mobile inter-facility transfer proposal cards (< 768px)
 * with 44px Approve/Reject touch targets.
 */

import type { TransferProposal } from '../types/supplyChain.ts';
import { TransferStatusIndicator } from './RiskBadge.tsx';

interface TransferCardListProps {
  proposals: readonly TransferProposal[];
  busy: boolean;
  onReviewTransfer: (proposalId: string, decision: 'Approved' | 'Rejected') => Promise<void>;
}

export function TransferCardList({
  proposals,
  busy,
  onReviewTransfer,
}: TransferCardListProps) {
  return (
    <div className="space-y-3 md:hidden">
      {proposals.map((proposal) => (
        <article
          key={proposal.id}
          className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {proposal.medicineCode} — {proposal.medicineName}
              </h3>
              <p className="font-mono-tabular text-xs text-[#475569]">
                Batch {proposal.batchId} · exp {proposal.batchDaysToExpiry}d · Transit{' '}
                {proposal.transitDays}d
              </p>
            </div>
            <TransferStatusIndicator status={proposal.status} />
          </div>

          <div className="mt-2.5 rounded bg-white p-2.5 text-xs text-[#334155]">
            <div>
              <strong className="text-[#0F172A]">From:</strong> {proposal.fromFacilityName}
            </div>
            <div className="mt-0.5">
              <strong className="text-[#0F172A]">To:</strong> {proposal.toFacilityName}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-2 text-center">
              <div>
                <span className="block text-[11px] text-[#475569]">Transfer Qty</span>
                <span className="font-mono-tabular text-sm font-bold text-[#0F172A]">
                  {proposal.quantity}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#475569]">Cover Gain</span>
                <span className="font-mono-tabular font-semibold text-[#146C2E]">
                  {proposal.recipientDaysOfCoverBefore}d→{proposal.recipientDaysOfCoverAfter}d
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#475569]">Donor Safety</span>
                <span className="font-mono-tabular font-semibold text-[#0F172A]">
                  {proposal.donorSafetyDaysRemaining}d
                </span>
              </div>
            </div>
            {proposal.wastagePreventedUnits > 0 && (
              <p className="mt-2 font-medium text-[#146C2E]">
                Rescues {proposal.wastagePreventedUnits} units from expiry wastage
              </p>
            )}
          </div>

          {proposal.status === 'Pending' ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onReviewTransfer(proposal.id, 'Approved')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg bg-[#146C2E] px-3 py-2 text-xs font-medium text-white hover:bg-[#0F5123] disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  check
                </span>
                <span>Approve</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onReviewTransfer(proposal.id, 'Rejected')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-[#B3261E] bg-white px-3 py-2 text-xs font-medium text-[#8C1D18] hover:bg-[#FCE8E6] disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  close
                </span>
                <span>Reject</span>
              </button>
            </div>
          ) : (
            <p className="mt-2.5 text-xs text-[#475569]">
              Finalized{proposal.reviewedBy ? ` by ${proposal.reviewedBy}` : ''}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
