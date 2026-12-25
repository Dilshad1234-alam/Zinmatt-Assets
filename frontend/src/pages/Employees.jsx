import React, { useMemo, useState } from 'react';
import {
  Search,
  Package,
  Phone,
  AlertTriangle,
  Archive,
  Users,
  Trash2,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import EmployeeAssetsModal from '../components/EmployeeAssetsModal';
import {
  ALLOTMENT_CATEGORIES,
  getEmployeeAllottedCount,
  getEmployeeCategoryTags,
  getEmployeeSearchableText,
  getPendingAndDamageNotes,
  hasEmployeeDamageFlag,
  splitEmployeeNameAndTag,
} from '../data/employeeAllotmentsData';
import { getInitials, toUpperClean } from '../utils/formatters';

const FILTER_PILLS = [
  { id: 'all', label: 'All' },
  { id: 'laptop', label: 'Has Laptop' },
  { id: 'mobile', label: 'Has Mobile' },
  { id: 'additional', label: 'Additional Gear' },
  { id: 'special', label: 'Stock / Special' },
];

function hasNonEmptyAsset(assetObj) {
  return Boolean(
    assetObj &&
      typeof assetObj === 'object' &&
      String(assetObj.model || '').trim().length > 0
  );
}

function hasLaptopAsset(emp) {
  if (hasNonEmptyAsset(emp?.assets?.laptop)) return true;
  const custom = emp?.assets?.custom || [];
  return custom.some(
    (item) =>
      hasNonEmptyAsset(item) &&
      /\b(laptop|computer|macbook|notebook|desktop|pc)\b/i.test(
        item.category || ''
      ) &&
      !/charger|stand|bag/i.test(item.category || '')
  );
}

function hasMobileAsset(emp) {
  if (hasNonEmptyAsset(emp?.assets?.mobile)) return true;
  const custom = emp?.assets?.custom || [];
  return custom.some(
    (item) =>
      hasNonEmptyAsset(item) &&
      /\b(mobile|phone|smartphone|iphone|handset)\b/i.test(
        item.category || ''
      ) &&
      !/charger|cover|case|stand/i.test(item.category || '')
  );
}

function hasAdditionalGear(emp) {
  const additional = emp?.assets?.additional || [];
  if (additional.some((item) => String(item || '').trim().length > 0)) {
    return true;
  }
  const custom = emp?.assets?.custom || [];
  return custom.some(
    (item) =>
      hasNonEmptyAsset(item) &&
      !(/\b(laptop|computer|macbook|notebook|desktop|pc|mobile|phone|smartphone|iphone|handset)\b/i.test(
        item.category || ''
      ) && !/charger|stand|bag|cover|case/i.test(item.category || ''))
  );
}

function hasSpecialStockNote(emp) {
  const assets = emp?.assets || {};
  for (const cat of ALLOTMENT_CATEGORIES) {
    const item = assets[cat.key];
    if (item && /\bstock\b/i.test(item.model || '')) return true;
  }
  if (
    Array.isArray(assets.custom) &&
    assets.custom.some(
      (c) =>
        /\bstock\b/i.test(c?.model || '') ||
        /\bstock\b/i.test(c?.category || '')
    )
  ) {
    return true;
  }
  if (
    Array.isArray(assets.additional) &&
    assets.additional.some((a) => /\bstock\b/i.test(a || ''))
  ) {
    return true;
  }
  return false;
}

function matchesEmployeeFilter(emp, filterId) {
  if (filterId === 'all') return true;
  if (filterId === 'laptop') return hasLaptopAsset(emp);
  if (filterId === 'mobile') return hasMobileAsset(emp);
  if (filterId === 'additional') return hasAdditionalGear(emp);
  if (filterId === 'special') {
    return (
      emp?.status === 'Stock' ||
      emp?.status === 'Flagged/Damage' ||
      hasEmployeeDamageFlag(emp) ||
      hasSpecialStockNote(emp)
    );
  }
  return true;
}

export default function Employees({
  employees,
  assets,
  onUpdateEmployee,
  onDeleteEmployee,
  onReturnAllottedItem,
  onMarkItemDamaged,
  focusedEmployeeId = null,
  onClearFocusedEmployee,
}) {
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);
  const [employeeToDelete, setEmployeeToDelete] = useState(null);

  const activeModalEmployeeId = selectedEmployeeId || focusedEmployeeId;

  const handleCloseModal = () => {
    setSelectedEmployeeId(null);
    if (onClearFocusedEmployee) onClearFocusedEmployee();
  };

  const employeesByFilter = useMemo(() => {
    const grouped = {};
    for (const pill of FILTER_PILLS) {
      grouped[pill.id] = employees.filter((emp) =>
        matchesEmployeeFilter(emp, pill.id)
      );
    }
    return grouped;
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const baseList = employeesByFilter[activeFilter] || employees;
    const q = query.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter((emp) => getEmployeeSearchableText(emp).includes(q));
  }, [employeesByFilter, activeFilter, employees, query]);

  const selectedEmployee = useMemo(() => {
    if (!activeModalEmployeeId) return null;
    return employees.find((e) => e.id === activeModalEmployeeId) || null;
  }, [employees, activeModalEmployeeId]);

  const selectedEmployeeIndividualAssets = useMemo(() => {
    if (!selectedEmployee) return [];
    return assets.filter((a) => a.assignedTo === selectedEmployee.name);
  }, [assets, selectedEmployee]);

  const pendingNotes = useMemo(
    () => getPendingAndDamageNotes(employees),
    [employees]
  );

  return (
    <div className="space-y-4">
      {/* Toolbar: Search + Filter Pills */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-lg">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, ID, phone, department, or asset model..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20 focus:border-[#FF6B00] transition-colors"
            />
          </div>

          <div className="text-xs sm:text-sm font-medium text-slate-500 tabular-nums shrink-0">
            Showing{' '}
            <span className="font-bold text-slate-900">
              {filteredEmployees.length}
            </span>{' '}
            of{' '}
            <span className="font-bold text-slate-900">{employees.length}</span>{' '}
            {employees.length === 1 ? 'employee' : 'employees'}
          </div>
        </div>

        {/* Quick Category / Status Filter Pills */}
        <div className="pt-3 border-t border-slate-100 flex items-center gap-2 flex-wrap">
          {FILTER_PILLS.map((pill) => {
            const active = activeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActiveFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF6B00] text-white shadow-sm shadow-orange-500/20'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {employeesByFilter[pill.id]?.length ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pending / Damage Notes Highlight Strip */}
      {pendingNotes.length > 0 && (
        <div className="bg-[#FFF7ED] border border-[#FED7AA] rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#9A3412] shrink-0">
            <AlertTriangle className="w-4 h-4 text-[#FF6B00] shrink-0" />
            <span>Pending / Damage Notes:</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap flex-1">
            {pendingNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => setSelectedEmployeeId(note.employeeId)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  note.type === 'damage'
                    ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                    : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200'
                }`}
              >
                {note.type === 'damage' ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Archive className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="font-bold">
                  {toUpperClean(note.employeeName)}
                </span>
                <span className="opacity-75">
                  · {toUpperClean(note.detail)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Employees Table Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="max-h-[calc(100vh-300px)] min-h-[340px] overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#FAFAFA] shadow-[inset_0_-1px_0_#E5E7EB]">
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5 min-w-[210px]">Employee</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Employee ID</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Phone</th>
                <th className="py-3.5 px-4 min-w-[260px]">Allotted Assets</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-5 text-right whitespace-nowrap">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 px-5 text-center">
                    <div className="w-11 h-11 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                      <Users className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      No matching employees found
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Try clearing your search query or switching filter pills.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => {
                  const { displayName, tag } = splitEmployeeNameAndTag(
                    emp.name
                  );
                  const categoryTags = getEmployeeCategoryTags(emp);
                  const totalItems = getEmployeeAllottedCount(emp);
                  const visibleTags = categoryTags.slice(0, 4);
                  const extraCount = categoryTags.length - visibleTags.length;

                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border ${
                              emp.status === 'Flagged/Damage'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : emp.status === 'Stock'
                                ? 'bg-sky-50 text-sky-700 border-sky-200'
                                : 'bg-[#FFF7ED] text-[#EA580C] border-[#FED7AA]'
                            }`}
                          >
                            {getInitials(displayName)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-900">
                                {toUpperClean(displayName)}
                              </span>
                              {tag && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wide">
                                  {toUpperClean(tag)}
                                </span>
                              )}
                            </div>
                            {emp.department && (
                              <p className="text-[11px] text-slate-500">
                                {toUpperClean(emp.department)}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                          {emp.id}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        {emp.phone ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {emp.phone}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        {categoryTags.length === 0 ? (
                          <span className="text-xs text-slate-400">
                            No items allotted
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center justify-center min-w-[24px] h-5 px-1.5 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] text-[11px] font-extrabold tabular-nums">
                              {totalItems}
                            </span>
                            {visibleTags.map((t) => (
                              <span
                                key={t.key}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                  t.damaged
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {t.label}
                                {t.qty > 1 && (
                                  <span className="text-[10px] font-bold text-[#EA580C] tabular-nums">
                                    ×{t.qty}
                                  </span>
                                )}
                              </span>
                            ))}
                            {extraCount > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-semibold tabular-nums">
                                +{extraCount} more
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={emp.status} />
                      </td>

                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedEmployeeId(emp.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#EA580C] bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA]/80 transition-colors cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5" />
                            <span>View assets</span>
                          </button>
                          {onDeleteEmployee && (
                            <button
                              type="button"
                              onClick={() => setEmployeeToDelete(emp)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title={`Delete ${displayName}`}
                              aria-label={`Delete ${displayName}`}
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
          </table>
        </div>
      </div>

      {/* Detailed View / Edit Allotted Assets Modal */}
      <EmployeeAssetsModal
        employee={selectedEmployee}
        individualAssets={selectedEmployeeIndividualAssets}
        onClose={handleCloseModal}
        onUpdateEmployee={onUpdateEmployee}
        onReturnAllottedItem={onReturnAllottedItem}
        onMarkItemDamaged={onMarkItemDamaged}
      />

      {/* Delete Employee Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(employeeToDelete)}
        onClose={() => setEmployeeToDelete(null)}
        onConfirm={() => {
          if (employeeToDelete && onDeleteEmployee) {
            onDeleteEmployee(employeeToDelete.id);
            if (activeModalEmployeeId === employeeToDelete.id) {
              handleCloseModal();
            }
          }
        }}
        title="Delete Employee"
        message={
          employeeToDelete
            ? `Are you sure you want to delete "${employeeToDelete.name}" (${employeeToDelete.id})? This removes the employee record from MongoDB.`
            : ''
        }
        confirmLabel="Delete Employee"
      />
    </div>
  );
}
