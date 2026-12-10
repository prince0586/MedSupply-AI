/**
 * @fileoverview Smart Resource Redistribution view (Module 3).
 * Displays constrained donor-to-recipient transfer proposals with Authorized Personnel Approval
 * (X-User-Role: pharmacist_admin | supply_director), TransferCardList, and AuditTrailSection.
 */

import { isUserRole, type DashboardSummary, type UserRole } from '../types/supplyChain.ts';
import { AuditTrailSection } from './AuditTrailSection.tsx';
import { TransferStatusIndicator } from './RiskBadge.tsx';
import { TransferCardList } from './TransferCardList.tsx';

interface RedistributionViewProps {
  summary: DashboardSummary;
  userRole: UserRole;
  actorName: string;
  busy: boolean;
  onChangeRole: (role: UserRole) => void;
  onChangeActorName: (name: string) => void;
  onReviewTransfer: (
    proposalId: string,
    decision: 'Approved' | 'Rejected',
  ) => Promise<void>;
}

export function RedistributionView({
  summary,
  userRole,
  actorName,
  busy,
  onChangeRole,
  onChangeActorName,
  onReviewTransfer,
}: RedistributionViewProps) {
  const isAuthorized =
    userRole === 'pharmacist_admin' || userRole === 'supply_director';

  const handleRoleChange = (value: string): void => {
    if (isUserRole(value)) {
      onChangeRole(value);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
          Smart Resource Redistribution
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
          Constrained donor-to-recipient matching enforcing &gt;= 7-day donor safety stock, batch shelf-life clearance, and shortest transit time.
        </p>
      </div>

      <section
        aria-labelledby="role-verification-heading"
        className="rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5"
      >
        <h2 id="role-verification-heading" className="text-base font-bold text-[#0F172A]">
          Authorized Personnel Verification (RBAC)
        </h2>
        <p id="operator-role-help" className="mt-1 text-xs leading-relaxed text-[#475569]">
          Transfer approvals and rejections require an authorized{' '}
          <code className="font-mono-tabular">X-User-Role</code> header (
          <code>pharmacist_admin</code> or <code>supply_director</code>). Selecting Viewer demonstrates server-side 403 Forbidden enforcement.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="min-w-0 lg:col-span-5">
            <label
              htmlFor="operator-role-select"
              className="block text-xs font-semibold text-[#334155]"
            >
              Active Operator Role
            </label>
            <select
              id="operator-role-select"
              aria-describedby="operator-role-help"
              value={userRole}
              onChange={(e) => handleRoleChange(e.target.value)}
              className="mt-1 min-h-[44px] w-full max-w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
            >
              <option value="pharmacist_admin">Pharmacist Admin (Authorized)</option>
              <option value="supply_director">Supply Director (Authorized)</option>
              <option value="viewer">Clinical Viewer (Read-Only · 403 on Approval)</option>
            </select>
          </div>

          <div className="min-w-0 lg:col-span-4">
            <label
              htmlFor="operator-name-input"
              className="block text-xs font-semibold text-[#334155]"
            >
              Approving Officer Name
            </label>
            <input
              id="operator-name-input"
              type="text"
              value={actorName}
              onChange={(e) => onChangeActorName(e.target.value)}
              maxLength={80}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>

          <div className="text-xs font-medium text-[#334155] sm:col-span-2 lg:col-span-3 lg:pb-2">
            Status:{' '}
            <span className={isAuthorized ? 'text-[#146C2E]' : 'text-[#8C1D18]'}>
              {isAuthorized
                ? 'Authorized to approve or reject'
                : 'Read-only (returns HTTP 403)'}
            </span>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="transfer-proposals-heading"
        className="rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5"
      >
        <h2
          id="transfer-proposals-heading"
          className="mb-3 text-base font-bold text-[#0F172A] sm:text-lg"
        >
          Inter-Facility Transfer Proposals
        </h2>

        {summary.transferProposals.length === 0 ? (
          <div className="rounded-lg border border-[#A8DAB5] bg-[#E6F4EA] p-4 text-sm text-[#0F5123]">
            All facilities currently meet safety-stock targets; no inter-facility redistribution transfers are required.
          </div>
        ) : (
          <>
            <TransferCardList
              proposals={summary.transferProposals}
              busy={busy}
              onReviewTransfer={onReviewTransfer}
            />

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="mb-3 text-left text-xs font-medium text-[#475569]">
                  Generated transfer proposals verifying donor safety stock (&gt;=7d), shelf-life clearance, and transit window.
                </caption>
                <thead>
                  <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                    <th scope="col" className="px-3 py-2.5">Medicine &amp; Batch</th>
                    <th scope="col" className="px-3 py-2.5">Route &amp; Transit</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Transfer Qty</th>
                    <th scope="col" className="px-3 py-2.5">Verified Constraints &amp; Impact</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Authorization</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.transferProposals.map((proposal) => (
                    <tr
                      key={proposal.id}
                      className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                    >
                      <td className="px-3 py-3">
                        <div className="font-medium text-[#0F172A]">
                          {proposal.medicineCode} — {proposal.medicineName}
                        </div>
                        <div className="font-mono-tabular text-xs text-[#475569]">
                          Batch {proposal.batchId} · exp {proposal.batchDaysToExpiry}d
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#334155]">
                        <div className="font-medium text-[#0F172A]">
                          {proposal.fromFacilityName}
                        </div>
                        <div>to {proposal.toFacilityName}</div>
                        <div className="font-mono-tabular text-[#475569]">
                          Transit: {proposal.transitDays}d
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular font-bold text-[#0F172A]">
                        {proposal.quantity}
                      </td>
                      <td className="px-3 py-3 text-xs leading-relaxed text-[#334155]">
                        <div>
                          Cover:{' '}
                          <span className="font-mono-tabular font-semibold text-[#B3261E]">
                            {proposal.recipientDaysOfCoverBefore}d
                          </span>{' '}
                          →{' '}
                          <span className="font-mono-tabular font-semibold text-[#146C2E]">
                            {proposal.recipientDaysOfCoverAfter}d
                          </span>
                        </div>
                        <div>
                          Donor safety remaining:{' '}
                          <span className="font-mono-tabular font-semibold text-[#0F172A]">
                            {proposal.donorSafetyDaysRemaining}d
                          </span>{' '}
                          (min 7d)
                        </div>
                        {proposal.wastagePreventedUnits > 0 && (
                          <div className="font-medium text-[#146C2E]">
                            Rescues {proposal.wastagePreventedUnits} units from expiry wastage
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <TransferStatusIndicator status={proposal.status} />
                        {proposal.reviewedBy && (
                          <div className="mt-1 text-xs text-[#475569]">
                            by {proposal.reviewedBy}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {proposal.status === 'Pending' ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onReviewTransfer(proposal.id, 'Approved')}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#146C2E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0F5123] disabled:opacity-60 whitespace-nowrap"
                            >
                              <span
                                className="material-symbols-outlined text-[16px]"
                                aria-hidden="true"
                              >
                                check
                              </span>
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onReviewTransfer(proposal.id, 'Rejected')}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#B3261E] bg-white px-3 py-1.5 text-xs font-medium text-[#8C1D18] hover:bg-[#FCE8E6] disabled:opacity-60 whitespace-nowrap"
                            >
                              <span
                                className="material-symbols-outlined text-[16px]"
                                aria-hidden="true"
                              >
                                close
                              </span>
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#475569]">Finalized</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <AuditTrailSection auditLogs={summary.auditLogs} />
    </div>
  );
}
