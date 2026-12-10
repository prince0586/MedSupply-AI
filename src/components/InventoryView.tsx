/**
 * @fileoverview Inventory Management view with 250ms debounced search, facility/risk filters,
 * FEFO batch inspection, stacked mobile cards, and inline validated stock updates.
 */

import { useEffect, useMemo, useState } from 'react';
import { MAX_INVENTORY_UNITS, SEARCH_DEBOUNCE_MS } from '../config/constants.ts';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import {
  isFacilityId,
  isRiskTier,
  type DashboardSummary,
  type FacilityId,
  type RiskTier,
} from '../types/supplyChain.ts';
import { InventoryCardList } from './InventoryCardList.tsx';
import { RiskIndicator } from './RiskBadge.tsx';

interface InventoryViewProps {
  summary: DashboardSummary;
  busy: boolean;
  onUpdateStock: (recordId: string, newTotalUnits: number) => Promise<void>;
  onAnnounce: (message: string) => void;
}

export function InventoryView({
  summary,
  busy,
  onUpdateStock,
  onAnnounce,
}: InventoryViewProps) {
  const [rawSearch, setRawSearch] = useState('');
  const debouncedSearch = useDebouncedValue(rawSearch.trim().toLowerCase(), SEARCH_DEBOUNCE_MS);
  const [facilityFilter, setFacilityFilter] = useState<'ALL' | FacilityId>('ALL');
  const [riskFilter, setRiskFilter] = useState<'ALL' | RiskTier>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');

  const recordMap = useMemo(
    () => new Map(summary.inventory.map((r) => [r.id, r])),
    [summary.inventory],
  );

  const filteredForecasts = useMemo(() => {
    return summary.forecasts.filter((f) => {
      if (facilityFilter !== 'ALL' && f.facilityId !== facilityFilter) return false;
      if (riskFilter !== 'ALL' && f.riskTier !== riskFilter) return false;
      if (debouncedSearch) {
        const haystack =
          `${f.facilityName} ${f.medicineName} ${f.medicineCode} ${f.recordId}`.toLowerCase();
        if (!haystack.includes(debouncedSearch)) return false;
      }
      return true;
    });
  }, [summary.forecasts, facilityFilter, riskFilter, debouncedSearch]);

  useEffect(() => {
    onAnnounce(
      `Showing ${filteredForecasts.length} of ${summary.forecasts.length} inventory records.`,
    );
  }, [filteredForecasts.length, summary.forecasts.length, onAnnounce]);

  const handleFacilityChange = (value: string): void => {
    setFacilityFilter(isFacilityId(value) ? value : 'ALL');
  };

  const handleRiskChange = (value: string): void => {
    setRiskFilter(isRiskTier(value) ? value : 'ALL');
  };

  const handleStartEdit = (recordId: string, currentStock: number): void => {
    setEditingId(recordId);
    setEditValue(String(currentStock));
  };

  const handleSaveEdit = async (recordId: string): Promise<void> => {
    const parsed = Number(editValue);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    await onUpdateStock(recordId, parsed);
    setEditingId(null);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
          Facility Medicine Inventory
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
          Real-time FEFO batch inventory across all 3 regional healthcare facilities with live stock adjustments.
        </p>
      </div>

      <section
        aria-label="Filter Inventory Records"
        className="grid grid-cols-1 gap-3 rounded-xl border border-[#CBD5E1] bg-white p-4 sm:grid-cols-2 lg:grid-cols-12"
      >
        <div className="min-w-0 sm:col-span-2 lg:col-span-6">
          <label
            htmlFor="inventory-search"
            className="block text-xs font-semibold text-[#334155]"
          >
            Search medicine or facility
          </label>
          <input
            id="inventory-search"
            type="search"
            value={rawSearch}
            onChange={(e) => setRawSearch(e.target.value)}
            placeholder="e.g. Epinephrine, Insulin, Metro General"
            className="mt-1 min-h-[44px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B]"
          />
        </div>

        <div className="min-w-0 lg:col-span-3">
          <label
            htmlFor="inventory-facility-filter"
            className="block text-xs font-semibold text-[#334155]"
          >
            Facility
          </label>
          <select
            id="inventory-facility-filter"
            value={facilityFilter}
            onChange={(e) => handleFacilityChange(e.target.value)}
            className="mt-1 min-h-[44px] w-full max-w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            <option value="ALL">All Facilities (3)</option>
            {summary.facilities.map((fac) => (
              <option key={fac.id} value={fac.id}>
                {fac.name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0 lg:col-span-3">
          <label
            htmlFor="inventory-risk-filter"
            className="block text-xs font-semibold text-[#334155]"
          >
            Risk Tier
          </label>
          <select
            id="inventory-risk-filter"
            value={riskFilter}
            onChange={(e) => handleRiskChange(e.target.value)}
            className="mt-1 min-h-[44px] w-full max-w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            <option value="ALL">All Risk Tiers</option>
            <option value="CRITICAL">Critical (&lt;= 7d)</option>
            <option value="WARNING">Warning (8–14d)</option>
            <option value="HEALTHY">Healthy (&gt; 14d)</option>
          </select>
        </div>
      </section>

      <InventoryCardList
        forecasts={filteredForecasts}
        recordMap={recordMap}
        editingId={editingId}
        editValue={editValue}
        busy={busy}
        onChangeEditValue={setEditValue}
        onStartEdit={handleStartEdit}
        onSaveEdit={handleSaveEdit}
        onCancelEdit={() => setEditingId(null)}
      />

      <section className="hidden rounded-xl border border-[#CBD5E1] bg-white p-5 md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="mb-3 text-left text-xs font-medium text-[#475569]">
              Facility-level medicine inventory showing active FEFO batches, daily burn rate, Days of Cover, and stockout risk ({filteredForecasts.length} records).
            </caption>
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                <th scope="col" className="px-3 py-2.5">Facility</th>
                <th scope="col" className="px-3 py-2.5">Medicine</th>
                <th scope="col" className="px-3 py-2.5">Active FEFO Batches</th>
                <th scope="col" className="px-3 py-2.5 text-right">Total Stock</th>
                <th scope="col" className="px-3 py-2.5 text-right">Daily Burn</th>
                <th scope="col" className="px-3 py-2.5 text-right">Days of Cover</th>
                <th scope="col" className="px-3 py-2.5">Risk Status</th>
                <th scope="col" className="px-3 py-2.5 text-right">Stock Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredForecasts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-sm text-[#475569]">
                    No inventory records match your current filters. Clear the search or select All Facilities.
                  </td>
                </tr>
              ) : (
                filteredForecasts.map((item) => {
                  const rec = recordMap.get(item.recordId);
                  const isEditing = editingId === item.recordId;
                  return (
                    <tr
                      key={item.recordId}
                      className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                    >
                      <td className="px-3 py-3 font-medium text-[#0F172A]">{item.facilityName}</td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-[#0F172A]">
                          {item.medicineCode} — {item.medicineName}
                        </div>
                        <div className="text-xs text-[#475569]">Unit: {item.unit}</div>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#334155]">
                        {rec && rec.batches.length > 0 ? (
                          <ul className="space-y-1">
                            {rec.batches.map((b) => (
                              <li key={b.batchId} className="font-mono-tabular">
                                {b.batchId}: {b.quantity}u · exp {b.daysToExpiry}d ({b.expiryDate})
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-[#8C1D18]">Depleted (0 batches)</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-[#0F172A]">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <label htmlFor={`edit-${item.recordId}`} className="sr-only">
                              New stock quantity for {item.medicineName} at {item.facilityName}
                            </label>
                            <input
                              id={`edit-${item.recordId}`}
                              type="number"
                              min={0}
                              max={MAX_INVENTORY_UNITS}
                              step="1"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="w-20 rounded border border-[#0B57D0] px-2 py-1 text-right text-sm text-[#0F172A]"
                            />
                          </div>
                        ) : (
                          `${item.currentStock}`
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-[#334155]">
                        {item.projectedDailyBurn.toFixed(2)}/d
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-[#0F172A]">
                        {item.daysOfCover}d
                      </td>
                      <td className="px-3 py-3">
                        <RiskIndicator tier={item.riskTier} />
                      </td>
                      <td className="px-3 py-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSaveEdit(item.recordId)}
                              className="min-h-[38px] rounded-md bg-[#0B57D0] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0842A0]"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="min-h-[38px] rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item.recordId, item.currentStock)}
                            className="min-h-[38px] rounded-md border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap"
                          >
                            Edit Stock
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
