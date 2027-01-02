import React, { useMemo, useState } from 'react';
import {
  Search,
  UserCheck,
  RotateCcw,
  PackagePlus,
  ShoppingCart,
  ArrowUpRight,
  Layers,
} from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { formatDisplayDate, toUpperClean } from '../utils/formatters';

const UNIT_FILTERS = [
  { id: 'ALL', label: 'ALL' },
  { id: 'AVAILABLE', label: 'AVAILABLE' },
  { id: 'ASSIGNED', label: 'ASSIGNED' },
  { id: 'ISSUE', label: 'REPAIR / DAMAGED' },
];

export default function AssetUnitsModal({
  masterAsset,
  units = [],
  onClose,
  onInspectEmployee,
  onQuickAssignUnit,
  onReturnUnit,
  onGoToPurchases,
}) {
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  const assetCode = masterAsset
    ? toUpperClean(masterAsset.assetId || masterAsset.id)
    : '';
  const assetName = masterAsset ? toUpperClean(masterAsset.name) : '';

  const counts = useMemo(() => {
    let available = 0;
    let assigned = 0;
    let issue = 0;
    for (const u of units) {
      if (u.status === 'AVAILABLE') available += 1;
      else if (u.status === 'ASSIGNED') assigned += 1;
      else issue += 1;
    }
    return {
      ALL: units.length,
      AVAILABLE: available,
      ASSIGNED: assigned,
      ISSUE: issue,
    };
  }, [units]);

  const filteredUnits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units.filter((u) => {
      if (filter === 'AVAILABLE' && u.status !== 'AVAILABLE') return false;
      if (filter === 'ASSIGNED' && u.status !== 'ASSIGNED') return false;
      if (
        filter === 'ISSUE' &&
        u.status !== 'REPAIR' &&
        u.status !== 'DAMAGED'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.unitId.toLowerCase().includes(q) ||
        (u.assignedToEmployeeId || '').toLowerCase().includes(q) ||
        (u.assignedToEmployeeName || '').toLowerCase().includes(q) ||
        (u.location || '').toLowerCase().includes(q) ||
        (u.modelDetail || '').toLowerCase().includes(q)
      );
    });
  }, [units, filter, query]);

  if (!masterAsset) return null;

  return (
    <Modal
      isOpen={Boolean(masterAsset)}
      onClose={onClose}
      title={`${assetCode} · ${assetName} — UNIT REGISTRY`}
      subtitle={`${counts.ALL} TOTAL UNITS · ${counts.ASSIGNED} ASSIGNED · ${counts.AVAILABLE} AVAILABLE${
        counts.ISSUE > 0 ? ` · ${counts.ISSUE} REPAIR/DAMAGED` : ''
      }`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              TOTAL UNITS
            </p>
            <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
              {counts.ALL}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#FFF7ED] border border-[#FED7AA]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A3412]">
              ASSIGNED
            </p>
            <p className="mt-1 text-lg font-extrabold text-[#EA580C] tabular-nums">
              {counts.ASSIGNED}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              AVAILABLE
            </p>
            <p className="mt-1 text-lg font-extrabold text-emerald-700 tabular-nums">
              {counts.AVAILABLE}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
              REPAIR / DAMAGED
            </p>
            <p className="mt-1 text-lg font-extrabold text-amber-700 tabular-nums">
              {counts.ISSUE}
            </p>
          </div>
        </div>

        {/* Filter Pills + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {UNIT_FILTERS.map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF6B00] text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {counts[pill.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search unit ID or employee..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20 focus:border-[#FF6B00]"
            />
          </div>
        </div>

        {/* Units Table */}
        <div className="max-h-80 overflow-y-auto border border-[#E5E7EB] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#FAFAFA] shadow-[inset_0_-1px_0_#E5E7EB]">
              <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3.5">UNIT ID</th>
                <th className="py-2.5 px-3">STATUS</th>
                <th className="py-2.5 px-3">HELD BY / LOCATION</th>
                <th className="py-2.5 px-3">DATE</th>
                <th className="py-2.5 px-3.5 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center text-slate-500">
                    <Layers className="w-5 h-5 mx-auto text-slate-300 mb-2" />
                    No matching units found.
                  </td>
                </tr>
              ) : (
                filteredUnits.map((unit) => (
                  <tr
                    key={unit.unitId}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] font-mono text-[11px] font-bold tabular-nums">
                        {unit.unitId}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusBadge status={unit.status} />
                    </td>
                    <td className="py-2.5 px-3">
                      {unit.assignedToEmployeeId ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onInspectEmployee?.(unit.assignedToEmployeeId);
                          }}
                          className="inline-flex items-center gap-1.5 text-left hover:text-[#EA580C] transition-colors cursor-pointer group"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                          <div>
                            <span className="font-bold text-slate-900 group-hover:text-[#EA580C]">
                              {toUpperClean(unit.assignedToEmployeeName)}
                            </span>{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({unit.assignedToEmployeeId})
                            </span>
                            {unit.modelDetail && (
                              <p className="text-[11px] text-slate-500 truncate max-w-[220px]">
                                {unit.modelDetail}
                              </p>
                            )}
                          </div>
                          <ArrowUpRight className="w-3 h-3 text-slate-400 group-hover:text-[#FF6B00] shrink-0" />
                        </button>
                      ) : (
                        <span className="font-semibold text-slate-600">
                          UNASSIGNED · {toUpperClean(unit.location || 'STOCK')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {unit.assignedDate ? formatDisplayDate(unit.assignedDate) : '—'}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      {unit.status === 'AVAILABLE' && onQuickAssignUnit && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onQuickAssignUnit(assetCode, unit.unitId);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] text-white text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <PackagePlus className="w-3 h-3" />
                          <span>ASSIGN</span>
                        </button>
                      )}
                      {unit.status === 'ASSIGNED' && onReturnUnit && (
                        <button
                          type="button"
                          onClick={() => onReturnUnit(unit)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>RETURN</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2.5 flex-wrap">
          {counts.AVAILABLE === 0 && onGoToPurchases ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToPurchases(masterAsset);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs font-bold tracking-wide shadow-sm cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>GO TO PURCHASES (ADD STOCK)</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">
              Each physical unit is locked to at most one employee at a time.
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold tracking-wide text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            CLOSE
          </button>
        </div>
      </div>
    </Modal>
  );
}
