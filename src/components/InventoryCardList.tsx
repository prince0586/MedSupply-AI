/**
 * @fileoverview Stacked mobile inventory card list (< 768px) with inline FEFO batch inspection
 * and 44px touch-target stock editing.
 */

import { MAX_INVENTORY_UNITS } from '../config/constants.ts';
import type { FacilityInventoryRecord, StockoutForecast } from '../types/supplyChain.ts';
import { RiskIndicator } from './RiskBadge.tsx';

interface InventoryCardListProps {
  forecasts: readonly StockoutForecast[];
  recordMap: ReadonlyMap<string, FacilityInventoryRecord>;
  editingId: string | null;
  editValue: string;
  busy: boolean;
  onChangeEditValue: (value: string) => void;
  onStartEdit: (recordId: string, currentStock: number) => void;
  onSaveEdit: (recordId: string) => Promise<void>;
  onCancelEdit: () => void;
}

export function InventoryCardList({
  forecasts,
  recordMap,
  editingId,
  editValue,
  busy,
  onChangeEditValue,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
}: InventoryCardListProps) {
  return (
    <section aria-label="Facility inventory list" className="space-y-3 md:hidden">
      <p className="text-xs font-medium text-[#475569]">
        Showing {forecasts.length} inventory records
      </p>

      {forecasts.length === 0 ? (
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-6 text-center text-sm text-[#475569]">
          No inventory records match your current filters. Clear the search or select All Facilities.
        </div>
      ) : (
        forecasts.map((item) => {
          const rec = recordMap.get(item.recordId);
          const isEditing = editingId === item.recordId;
          return (
            <article
              key={item.recordId}
              className="rounded-xl border border-[#CBD5E1] bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    {item.medicineCode} — {item.medicineName}
                  </h2>
                  <p className="text-xs text-[#475569]">{item.facilityName}</p>
                </div>
                <RiskIndicator tier={item.riskTier} compact />
              </div>

              <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#F8FAFC] p-2.5 text-center">
                <div>
                  <dt className="text-[11px] text-[#475569]">Stock</dt>
                  <dd className="mt-0.5 font-mono-tabular text-sm font-bold text-[#0F172A]">
                    {item.currentStock}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#475569]">Burn/day</dt>
                  <dd className="mt-0.5 font-mono-tabular text-sm font-medium text-[#334155]">
                    {item.projectedDailyBurn.toFixed(2)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#475569]">Cover</dt>
                  <dd className="mt-0.5 font-mono-tabular text-sm font-bold text-[#0F172A]">
                    {item.daysOfCover}d
                  </dd>
                </div>
              </dl>

              <div className="mt-3 text-xs text-[#334155]">
                <span className="font-semibold text-[#0F172A]">FEFO Batches: </span>
                {rec && rec.batches.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 font-mono-tabular">
                    {rec.batches.map((b) => (
                      <li key={b.batchId}>
                        {b.batchId}: {b.quantity}u · exp {b.daysToExpiry}d ({b.expiryDate})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-[#8C1D18]">Depleted (0 batches)</span>
                )}
              </div>

              <div className="mt-3 border-t border-[#E2E8F0] pt-3">
                {isEditing ? (
                  <div className="space-y-2">
                    <label
                      htmlFor={`mobile-edit-${item.recordId}`}
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      New Stock Quantity ({item.unit})
                    </label>
                    <input
                      id={`mobile-edit-${item.recordId}`}
                      type="number"
                      min={0}
                      max={MAX_INVENTORY_UNITS}
                      step="1"
                      value={editValue}
                      onChange={(e) => onChangeEditValue(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-[#0B57D0] px-3 py-2 font-mono-tabular text-sm text-[#0F172A]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSaveEdit(item.recordId)}
                        className="min-h-[44px] rounded-lg bg-[#0B57D0] px-3 py-2 text-xs font-medium text-white hover:bg-[#0842A0]"
                      >
                        Save Stock
                      </button>
                      <button
                        type="button"
                        onClick={onCancelEdit}
                        className="min-h-[44px] rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onStartEdit(item.recordId, item.currentStock)}
                    className="min-h-[44px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    Edit Stock
                  </button>
                )}
              </div>
            </article>
          );
        })
      )}
    </section>
  );
}
