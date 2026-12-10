/**
 * @fileoverview WCAG 2.1 AA high-contrast Risk & Status indicator component.
 * Never relies on color alone: always pairs explicit text label + Material Symbol icon.
 */

import type { ProcurementUrgency, RiskTier, TransferStatus } from '../types/supplyChain.ts';

interface RiskIndicatorProps {
  tier: RiskTier;
  compact?: boolean;
}

const RISK_META: Record<
  RiskTier,
  { label: string; icon: string; className: string }
> = {
  CRITICAL: {
    label: 'Critical (<=7d)',
    icon: 'error',
    className: 'bg-[#FCE8E6] text-[#8C1D18] border-[#F2B8B5]',
  },
  WARNING: {
    label: 'Warning (8–14d)',
    icon: 'warning',
    className: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  },
  HEALTHY: {
    label: 'Healthy (>14d)',
    icon: 'check_circle',
    className: 'bg-[#E6F4EA] text-[#0F5123] border-[#A8DAB5]',
  },
};

export function RiskIndicator({ tier, compact = false }: RiskIndicatorProps) {
  const meta = RISK_META[tier];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className}`}
    >
      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
        {meta.icon}
      </span>
      <span>{compact ? tier.charAt(0) + tier.slice(1).toLowerCase() : meta.label}</span>
    </span>
  );
}

interface TransferStatusIndicatorProps {
  status: TransferStatus;
}

const TRANSFER_META: Record<
  TransferStatus,
  { label: string; icon: string; className: string }
> = {
  Pending: {
    label: 'Pending Approval',
    icon: 'schedule',
    className: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  },
  Approved: {
    label: 'Approved',
    icon: 'verified',
    className: 'bg-[#E6F4EA] text-[#0F5123] border-[#A8DAB5]',
  },
  Rejected: {
    label: 'Rejected',
    icon: 'cancel',
    className: 'bg-[#FCE8E6] text-[#8C1D18] border-[#F2B8B5]',
  },
};

export function TransferStatusIndicator({ status }: TransferStatusIndicatorProps) {
  const meta = TRANSFER_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className}`}
    >
      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
        {meta.icon}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}

interface ProcurementUrgencyIndicatorProps {
  urgency: ProcurementUrgency;
}

const PROCUREMENT_META: Record<
  ProcurementUrgency,
  { label: string; icon: string; className: string }
> = {
  IMMEDIATE_EXPEDITE: {
    label: 'Immediate Expedite',
    icon: 'priority_high',
    className: 'bg-[#FCE8E6] text-[#8C1D18] border-[#F2B8B5]',
  },
  ORDER_NOW: {
    label: 'Order Now (<= ROP)',
    icon: 'shopping_cart_checkout',
    className: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  },
  MONITOR: {
    label: 'Monitor Stock',
    icon: 'check_circle',
    className: 'bg-[#E6F4EA] text-[#0F5123] border-[#A8DAB5]',
  },
};

export function ProcurementUrgencyIndicator({
  urgency,
}: ProcurementUrgencyIndicatorProps) {
  const meta = PROCUREMENT_META[urgency];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className}`}
    >
      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
        {meta.icon}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}
