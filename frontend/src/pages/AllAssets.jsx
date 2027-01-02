import React, { useMemo, useState } from 'react';
import {
  Search,
  Trash2,
  PackageOpen,
  Pencil,
  Building2,
  MapPin,
  Archive,
  ArrowUpRight,
  Layers,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import MasterAssetModal from '../components/MasterAssetModal';
import EmployeeAssetsModal from '../components/EmployeeAssetsModal';
import AssetUnitsModal from '../components/AssetUnitsModal';
import {
  LOCATION_COLUMNS,
  getAssetTotal,
  getAssetTotalAmount,
} from '../data/masterAssetsData';
import {
  ALLOTMENT_CATEGORIES,
  getEmployeeAllottedCount,
  isStockPlaceholderRecord,
} from '../data/employeeAllotmentsData';
import { formatINR, toUpperClean } from '../utils/formatters';

export default function AllAssets({
  masterAssets,
  assetUnits = [],
  employees = [],
  onSaveMasterAsset,
  onDeleteMasterAsset,
  onUpdateEmployee,
  onReturnAllottedItem,
  onMarkItemDamaged,
  onInspectEmployee,
  onQuickAssignUnit,
  onGoToPurchases,
  locationFilter,
  onChangeLocationFilter,
  isMasterModalOpen,
  editingMasterAsset,
  onOpenEditMaster,
  onCloseMasterModal,
}) {
  const [masterQuery, setMasterQuery] = useState('');
  const [masterToDelete, setMasterToDelete] = useState(null);
  const [selectedStockPoolId, setSelectedStockPoolId] = useState(null);
  const [inspectUnitsAssetId, setInspectUnitsAssetId] = useState(null);

  const unitsByAssetId = useMemo(() => {
    const map = new Map();
    for (const u of assetUnits) {
      const code = toUpperClean(u.assetId);
      if (!map.has(code)) map.set(code, []);
      map.get(code).push(u);
    }
    return map;
  }, [assetUnits]);

  const hasLoadedUnits = assetUnits.length > 0;

  const unitStatsByAssetId = useMemo(() => {
    const stats = new Map();
    for (const item of masterAssets) {
      const code = toUpperClean(item.assetId || item.id);
      const list = unitsByAssetId.get(code) || [];
      if (hasLoadedUnits || list.length > 0) {
        let assigned = 0;
        let available = 0;
        let issue = 0;
        for (const u of list) {
          const st = toUpperClean(u.status);
          if (st === 'ASSIGNED') assigned += 1;
          else if (st === 'AVAILABLE') available += 1;
          else issue += 1;
        }
        stats.set(code, {
          total: list.length,
          assigned,
          available,
          issue,
        });
      } else {
        const total = getAssetTotal(item);
        stats.set(code, {
          total,
          assigned: 0,
          available: total,
          issue: 0,
        });
      }
    }
    return stats;
  }, [masterAssets, unitsByAssetId, hasLoadedUnits]);

  const inspectUnitsAsset = useMemo(() => {
    if (!inspectUnitsAssetId) return null;
    return (
      masterAssets.find(
        (m) => toUpperClean(m.assetId || m.id) === inspectUnitsAssetId
      ) || null
    );
  }, [masterAssets, inspectUnitsAssetId]);

  const stockPoolRecords = useMemo(
    () => employees.filter(isStockPlaceholderRecord),
    [employees]
  );

  const selectedStockPool = useMemo(() => {
    if (!selectedStockPoolId) return null;
    return stockPoolRecords.find((r) => r.id === selectedStockPoolId) || null;
  }, [stockPoolRecords, selectedStockPoolId]);

  const selectedLocation = useMemo(() => {
    if (!locationFilter || locationFilter === 'All') return null;
    return LOCATION_COLUMNS.find((loc) => loc.key === locationFilter) || null;
  }, [locationFilter]);

  const filteredMasterAssets = useMemo(() => {
    const q = masterQuery.trim().toLowerCase();
    return masterAssets.filter((item) => {
      if (selectedLocation) {
        const count = Number(item[selectedLocation.key]) || 0;
        if (count <= 0) return false;
      }
      if (!q) return true;
      const code = String(item.assetId || item.id || '').toLowerCase();
      return item.name.toLowerCase().includes(q) || code.includes(q);
    });
  }, [masterAssets, masterQuery, selectedLocation]);

  const masterColumnTotals = useMemo(() => {
    const totals = {
      aBlock: 0,
      bBlock: 0,
      cBlock: 0,
      lansloom: 0,
      registeredOffice: 0,
      stock: 0,
      total: 0,
      assigned: 0,
      available: 0,
      issue: 0,
      totalAmount: 0,
      officeAmount: 0,
    };
    for (const item of filteredMasterAssets) {
      const code = toUpperClean(item.assetId || item.id);
      const uStat = unitStatsByAssetId.get(code) || {
        total: getAssetTotal(item),
        assigned: 0,
        available: getAssetTotal(item),
        issue: 0,
      };
      const unitAmt = Math.max(0, Number(item.unitAmount) || 0);
      totals.aBlock += Number(item.aBlock) || 0;
      totals.bBlock += Number(item.bBlock) || 0;
      totals.cBlock += Number(item.cBlock) || 0;
      totals.lansloom += Number(item.lansloom) || 0;
      totals.registeredOffice += Number(item.registeredOffice) || 0;
      totals.stock += Number(item.stock) || 0;
      totals.total += uStat.total;
      totals.assigned += uStat.assigned;
      totals.available += uStat.available;
      totals.issue += uStat.issue;
      totals.totalAmount += getAssetTotalAmount(item);
      if (selectedLocation) {
        totals.officeAmount += (Number(item[selectedLocation.key]) || 0) * unitAmt;
      }
    }
    return totals;
  }, [filteredMasterAssets, selectedLocation, unitStatsByAssetId]);

  const visibleLocationColumns = selectedLocation
    ? [selectedLocation]
    : LOCATION_COLUMNS;
  const selectedOfficeUnits = selectedLocation
    ? masterColumnTotals[selectedLocation.key]
    : masterColumnTotals.total;
  const displayedGrandValue = selectedLocation
    ? masterColumnTotals.officeAmount
    : masterColumnTotals.totalAmount;
  const masterColSpan = visibleLocationColumns.length + 8;

  return (
    <div className="space-y-4">
      {/* Toolbar: Master Inventory Title + Search + Office Filter Pills */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5">
        {/* Top Row: Heading Badge & Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5 self-start">
            <div className="w-9 h-9 rounded-lg bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                  Master Inventory
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] text-[11px] font-bold tabular-nums">
                  {masterAssets.length} items
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Office-wise asset counts, unit pricing &amp; store stock
              </p>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 lg:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={masterQuery}
              onChange={(e) => setMasterQuery(e.target.value)}
              placeholder={
                selectedLocation
                  ? `Search assets by name or ID in ${selectedLocation.label}...`
                  : 'Search master assets by name or ID (e.g. MA-08, CAMERA)...'
              }
              className="w-full pl-10 pr-4 py-2 text-sm bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20 focus:border-[#FF6B00] transition-colors"
            />
          </div>
        </div>

        {/* Second Row: Office / Location Filter Pills + Summary Counter */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 mr-1">
              <MapPin className="w-3.5 h-3.5" />
              Office:
            </span>
            <button
              type="button"
              onClick={() => onChangeLocationFilter('All')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                !selectedLocation
                  ? 'bg-[#FF6B00] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
              }`}
            >
              All
            </button>
            {LOCATION_COLUMNS.map((loc) => {
              const active = locationFilter === loc.key;
              return (
                <button
                  key={loc.key}
                  type="button"
                  onClick={() => onChangeLocationFilter(loc.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF6B00] text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                  }`}
                >
                  {loc.label}
                </button>
              );
            })}
          </div>

          {selectedLocation ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] text-xs font-semibold text-[#9A3412] tabular-nums shrink-0 self-start sm:self-auto flex-wrap">
              <span className="font-bold text-[#EA580C]">
                {selectedLocation.label}:
              </span>
              <span>
                <strong className="text-slate-900">
                  {filteredMasterAssets.length}
                </strong>{' '}
                {filteredMasterAssets.length === 1 ? 'item type' : 'item types'}
              </span>
              <span className="text-[#EA580C]">•</span>
              <span>
                <strong className="text-[#EA580C]">
                  {selectedOfficeUnits.toLocaleString('en-IN')}
                </strong>{' '}
                {selectedOfficeUnits === 1 ? 'unit' : 'units'}
              </span>
              {displayedGrandValue > 0 && (
                <>
                  <span className="text-[#EA580C]">•</span>
                  <strong className="text-emerald-700">
                    {formatINR(displayedGrandValue)}
                  </strong>
                </>
              )}
            </div>
          ) : (
            <div className="text-xs font-medium text-slate-500 tabular-nums shrink-0 flex items-center gap-1.5 flex-wrap">
              <span>
                Showing{' '}
                <strong className="text-slate-900">
                  {filteredMasterAssets.length}
                </strong>{' '}
                of{' '}
                <strong className="text-slate-900">{masterAssets.length}</strong>{' '}
                items
              </span>
              <span>•</span>
              <span>
                Total:{' '}
                <strong className="text-slate-900">
                  {masterColumnTotals.total.toLocaleString('en-IN')}
                </strong>
              </span>
              <span>•</span>
              <span>
                Assigned:{' '}
                <strong className="text-[#EA580C]">
                  {masterColumnTotals.assigned.toLocaleString('en-IN')}
                </strong>
              </span>
              <span>•</span>
              <span>
                Available:{' '}
                <strong className="text-emerald-700">
                  {masterColumnTotals.available.toLocaleString('en-IN')}
                </strong>
              </span>
              {masterColumnTotals.issue > 0 && (
                <>
                  <span>•</span>
                  <span>
                    Repair/Damaged:{' '}
                    <strong className="text-amber-700">
                      {masterColumnTotals.issue.toLocaleString('en-IN')}
                    </strong>
                  </span>
                </>
              )}
              {masterColumnTotals.totalAmount > 0 && (
                <>
                  <span>•</span>
                  <span>
                    Value:{' '}
                    <strong className="text-emerald-700">
                      {formatINR(masterColumnTotals.totalAmount)}
                    </strong>
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reserve Stock Pools (e.g. ZINMATT Stock Reserve — shown in All Assets without double-counting Master Inventory totals) */}
      {stockPoolRecords.length > 0 &&
        (!selectedLocation || selectedLocation.key === 'stock') && (
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-900 shrink-0 uppercase">
                <Archive className="w-4 h-4 text-sky-600 shrink-0" />
                <span>RESERVE STOCK POOLS:</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {stockPoolRecords.map((pool) => {
                  const detailSummary = ALLOTMENT_CATEGORIES.map(
                    (c) => pool.assets?.[c.key]
                  )
                    .filter((x) => x && x.model)
                    .map((x) => toUpperClean(x.model))
                    .join(', ');
                  const count = getEmployeeAllottedCount(pool);
                  return (
                    <button
                      key={pool.id}
                      type="button"
                      onClick={() => setSelectedStockPoolId(pool.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border bg-white hover:bg-sky-100/70 text-sky-800 border-sky-200 transition-colors cursor-pointer"
                    >
                      <span className="font-mono text-[11px] text-sky-600">
                        {toUpperClean(pool.id)}
                      </span>
                      <span className="font-bold">
                        {toUpperClean(pool.name)}
                      </span>
                      <span className="opacity-80">
                        ·{' '}
                        {detailSummary ||
                          `${count} ${count === 1 ? 'ITEM' : 'ITEMS'}`}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
            <span className="text-[11px] font-medium text-sky-700/90 leading-snug sm:text-right ml-auto">
              Tracked separately (not double-counted in Master totals)
            </span>
          </div>
        )}

      {/* Master Inventory Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="max-h-[calc(100vh-285px)] min-h-[360px] overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#FAFAFA] shadow-[inset_0_-1px_0_#E5E7EB]">
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5 whitespace-nowrap w-[104px]">ID</th>
                <th className="py-3.5 px-4 min-w-[190px]">Asset Name</th>
                {visibleLocationColumns.map((loc) => {
                  const isFocused = Boolean(selectedLocation);
                  return (
                    <th
                      key={loc.key}
                      className={`py-3.5 px-3 text-center whitespace-nowrap ${
                        isFocused ? 'bg-[#FFF7ED] text-[#EA580C] font-bold' : ''
                      }`}
                    >
                      {loc.label}
                    </th>
                  );
                })}
                <th
                  className={`py-3.5 px-3 text-center whitespace-nowrap ${
                    selectedLocation
                      ? 'text-slate-500'
                      : 'text-slate-700 bg-slate-100/70'
                  }`}
                >
                  TOTAL
                </th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap text-[#EA580C] bg-[#FFF7ED]/70">
                  ASSIGNED
                </th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap text-emerald-700 bg-emerald-50/70">
                  AVAILABLE
                </th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">
                  Unit Amount
                </th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">
                  {selectedLocation ? `${selectedLocation.label} Value` : 'Total Value'}
                </th>
                <th className="py-3.5 px-5 text-right whitespace-nowrap">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredMasterAssets.length === 0 ? (
                <tr>
                  <td colSpan={masterColSpan} className="py-14 px-5 text-center">
                    <div className="w-11 h-11 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                      <PackageOpen className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      No matching master assets
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Try clearing your search or selecting &ldquo;All&rdquo;
                      offices.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredMasterAssets.map((item) => {
                  const assetCode = toUpperClean(item.assetId || item.id);
                  const uStat = unitStatsByAssetId.get(assetCode) || {
                    total: getAssetTotal(item),
                    assigned: 0,
                    available: getAssetTotal(item),
                    issue: 0,
                  };
                  const unitAmt = Math.max(0, Number(item.unitAmount) || 0);
                  const rowValue = selectedLocation
                    ? (Number(item[selectedLocation.key]) || 0) * unitAmt
                    : getAssetTotalAmount(item);

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInspectUnitsAssetId(assetCode)}
                          className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#FFF7ED] hover:bg-[#FFEDD5] text-[#C2410C] border border-[#FED7AA] font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer"
                          title={`Inspect individual units for ${assetCode}`}
                        >
                          {assetCode}
                        </button>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">
                          {toUpperClean(item.name)}
                        </span>
                      </td>

                      {visibleLocationColumns.map((loc) => {
                        const val = Number(item[loc.key]) || 0;
                        const isFocused = Boolean(selectedLocation);
                        return (
                          <td
                            key={loc.key}
                            className={`py-3 px-3 text-center tabular-nums whitespace-nowrap ${
                              isFocused ? 'bg-[#FFF7ED]' : ''
                            }`}
                          >
                            {isFocused ? (
                              <span className="inline-flex items-center justify-center min-w-[38px] px-2.5 py-1 rounded-full bg-white text-[#EA580C] border border-[#FED7AA] text-xs font-extrabold tabular-nums shadow-[0_1px_1px_rgba(255,107,0,0.08)]">
                                {val.toLocaleString('en-IN')}
                              </span>
                            ) : val > 0 ? (
                              <span className="font-semibold text-slate-800">
                                {val.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              <span className="text-slate-300">0</span>
                            )}
                          </td>
                        );
                      })}

                      <td className="py-3 px-3 text-center whitespace-nowrap bg-slate-50/40">
                        <span className="inline-flex items-center justify-center min-w-[36px] px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200/80 text-xs font-extrabold tabular-nums">
                          {uStat.total.toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap bg-[#FFF7ED]/30">
                        <button
                          type="button"
                          onClick={() => setInspectUnitsAssetId(assetCode)}
                          className={`inline-flex items-center justify-center min-w-[36px] px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums transition-colors cursor-pointer ${
                            uStat.assigned > 0
                              ? 'bg-[#FFF7ED] hover:bg-[#FFEDD5] text-[#EA580C] border border-[#FED7AA]'
                              : 'bg-slate-50 text-slate-400 border border-slate-200/60'
                          }`}
                          title={`View ${uStat.assigned} assigned unit(s)`}
                        >
                          {uStat.assigned.toLocaleString('en-IN')}
                        </button>
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap bg-emerald-50/25">
                        <button
                          type="button"
                          onClick={() => setInspectUnitsAssetId(assetCode)}
                          className={`inline-flex items-center justify-center min-w-[36px] px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums transition-colors cursor-pointer ${
                            uStat.available > 0
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200'
                          }`}
                          title={`View ${uStat.available} available unit(s)`}
                        >
                          {uStat.available.toLocaleString('en-IN')}
                        </button>
                      </td>

                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        {unitAmt > 0 ? (
                          <span className="font-semibold text-slate-800">
                            {formatINR(unitAmt)}
                          </span>
                        ) : (
                          <span className="text-slate-300">{formatINR(0)}</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        {rowValue > 0 ? (
                          <span className="font-bold text-slate-900">
                            {formatINR(rowValue)}
                          </span>
                        ) : (
                          <span className="text-slate-300">{formatINR(0)}</span>
                        )}
                      </td>

                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectUnitsAssetId(assetCode)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#EA580C] bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA]/80 transition-colors cursor-pointer"
                            title={`Inspect unique units for ${assetCode}`}
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Units</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenEditMaster(item)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:text-[#EA580C] bg-white hover:bg-[#FFF7ED] border border-[#E5E7EB] hover:border-[#FED7AA] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          {onDeleteMasterAsset && (
                            <button
                              type="button"
                              onClick={() => setMasterToDelete(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title={`Delete ${item.name}`}
                              aria-label={`Delete ${item.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Summary Footer Row */}
            {filteredMasterAssets.length > 0 && (
              <tfoot className="sticky bottom-0 z-10 bg-[#FFF7ED] shadow-[inset_0_2px_0_#FED7AA]">
                <tr className="text-sm font-extrabold text-slate-900">
                  <td colSpan={2} className="py-3.5 px-5 whitespace-nowrap">
                    <span className="text-[#9A3412]">
                      {selectedLocation
                        ? `${selectedLocation.label} Total (${filteredMasterAssets.length} ${
                            filteredMasterAssets.length === 1
                              ? 'item type'
                              : 'item types'
                          })`
                        : `Total (${filteredMasterAssets.length} ${
                            filteredMasterAssets.length === 1
                              ? 'item'
                              : 'items'
                          })`}
                    </span>
                  </td>
                  {visibleLocationColumns.map((loc) => (
                    <td
                      key={loc.key}
                      className="py-3.5 px-3 text-center tabular-nums whitespace-nowrap"
                    >
                      {selectedLocation ? (
                        <span className="inline-flex items-center justify-center min-w-[46px] px-3 py-1 rounded-full bg-[#FF6B00] text-white text-xs font-extrabold tabular-nums shadow-sm">
                          {masterColumnTotals[loc.key].toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <span className="text-[#9A3412]">
                          {masterColumnTotals[loc.key].toLocaleString('en-IN')}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    <span className="inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-full bg-slate-800 text-white text-xs font-extrabold tabular-nums shadow-sm">
                      {masterColumnTotals.total.toLocaleString('en-IN')}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    <span className="inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-full bg-[#FF6B00] text-white text-xs font-extrabold tabular-nums shadow-sm">
                      {masterColumnTotals.assigned.toLocaleString('en-IN')}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    <span className="inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold tabular-nums shadow-sm">
                      {masterColumnTotals.available.toLocaleString('en-IN')}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-right text-xs font-semibold text-[#C2410C] whitespace-nowrap">
                    Grand Value
                  </td>
                  <td className="py-3.5 px-3 text-right whitespace-nowrap">
                    <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold tabular-nums shadow-sm">
                      {formatINR(displayedGrandValue)}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right text-xs font-semibold text-[#C2410C] whitespace-nowrap">
                    {selectedLocation
                      ? `${selectedOfficeUnits.toLocaleString('en-IN')} ${
                          selectedOfficeUnits === 1 ? 'unit' : 'units'
                        }`
                      : 'Grand Total'}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Add / Edit Master Asset Modal */}
      <MasterAssetModal
        isOpen={isMasterModalOpen}
        onClose={onCloseMasterModal}
        onSave={onSaveMasterAsset}
        editingItem={editingMasterAsset}
        existingMasterAssets={masterAssets}
      />

      {/* Reserve Stock Pool Inspector Modal (e.g. ZINMATT) */}
      <EmployeeAssetsModal
        employee={selectedStockPool}
        masterAssets={masterAssets}
        allAssetUnits={assetUnits}
        onClose={() => setSelectedStockPoolId(null)}
        onUpdateEmployee={onUpdateEmployee}
        onReturnAllottedItem={onReturnAllottedItem}
        onMarkItemDamaged={onMarkItemDamaged}
        onGoToPurchases={onGoToPurchases}
      />

      {/* Asset Units Registry Modal */}
      <AssetUnitsModal
        masterAsset={inspectUnitsAsset}
        units={
          inspectUnitsAssetId
            ? unitsByAssetId.get(inspectUnitsAssetId) || []
            : []
        }
        onClose={() => setInspectUnitsAssetId(null)}
        onInspectEmployee={onInspectEmployee}
        onQuickAssignUnit={onQuickAssignUnit}
        onReturnUnit={(unit) => {
          onReturnAllottedItem?.({
            employeeId: unit.assignedToEmployeeId,
            employeeName: unit.assignedToEmployeeName,
            assetId: unit.assetId,
            unitIds: [unit.unitId],
            categoryLabel: unit.assetName,
            model: unit.modelDetail || unit.assetName,
            qty: 1,
            returnStatus: 'AVAILABLE',
            notes: `RETURNED FROM UNIT REGISTRY (${unit.unitId})`,
          });
        }}
        onGoToPurchases={onGoToPurchases}
      />

      {/* Delete Confirmation Dialog (Master Assets) */}
      <ConfirmDialog
        isOpen={Boolean(masterToDelete)}
        onClose={() => setMasterToDelete(null)}
        onConfirm={() => {
          if (masterToDelete && onDeleteMasterAsset) {
            onDeleteMasterAsset(masterToDelete.id);
          }
        }}
        title="Delete Master Asset"
        message={
          masterToDelete
            ? `Are you sure you want to delete "${masterToDelete.name}" (${masterToDelete.id}) from Master Inventory? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Master Asset"
      />
    </div>
  );
}
