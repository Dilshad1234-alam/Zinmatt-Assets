import React, { useMemo, useState } from 'react';
import {
  Search,
  Package,
  Phone,
  AlertTriangle,
  Users,
  Trash2,
  Pencil,
  Plus,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import Modal from '../components/Modal';
import EmployeeAssetsModal from '../components/EmployeeAssetsModal';
import {
  getEmployeeAllottedCount,
  getEmployeeSearchableText,
  getPendingAndDamageNotes,
  hasEmployeeDamageFlag,
  isStockPlaceholderRecord,
  splitEmployeeNameAndTag,
} from '../data/employeeAllotmentsData';
import { getInitials, toUpperClean } from '../utils/formatters';

const FILTER_PILLS = [
  { id: 'all', label: 'ALL' },
  { id: 'allotted', label: 'HAS ALLOTTED' },
  { id: 'laptop', label: 'HAS LAPTOP' },
  { id: 'mobile', label: 'HAS MOBILE' },
  { id: 'additional', label: 'ADDITIONAL GEAR' },
  { id: 'flagged', label: 'FLAGGED / DAMAGE' },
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

function matchesEmployeeFilter(emp, filterId) {
  if (filterId === 'all') return true;
  if (filterId === 'allotted') return getEmployeeAllottedCount(emp) > 0;
  if (filterId === 'laptop') return hasLaptopAsset(emp);
  if (filterId === 'mobile') return hasMobileAsset(emp);
  if (filterId === 'additional') return hasAdditionalGear(emp);
  if (filterId === 'flagged') {
    return emp?.status === 'Flagged/Damage' || hasEmployeeDamageFlag(emp);
  }
  return true;
}

export default function Employees({
  employees,
  assets,
  masterAssets = [],
  assetUnits = [],
  activeFilter: controlledFilter,
  onChangeFilter,
  onUpdateEmployee,
  onDeleteEmployee,
  onAssignUnit,
  onReturnAllottedItem,
  onMarkItemDamaged,
  onQuickAssignEmployee,
  onGoToPurchases,
  focusedEmployeeId = null,
  onClearFocusedEmployee,
}) {
  const [query, setQuery] = useState('');
  const [localFilter, setLocalFilter] = useState('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);
  const [employeeToDelete, setEmployeeToDelete] = useState(null);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editError, setEditError] = useState('');

  const activeFilter = controlledFilter ?? localFilter;
  const setActiveFilter = onChangeFilter || setLocalFilter;

  const openEditEmployee = (emp) => {
    setEditingEmployee(emp);
    setEditName(toUpperClean(emp.name));
    setEditPhone(emp.phone || '');
    setEditDepartment(toUpperClean(emp.department));
    setEditError('');
  };

  const handleSaveEmployeeEdit = (e) => {
    e.preventDefault();
    if (!editingEmployee) return;
    const cleanName = toUpperClean(editName);
    if (!cleanName) {
      setEditError('Employee name is required.');
      return;
    }
    onUpdateEmployee?.({
      ...editingEmployee,
      name: cleanName,
      phone: editPhone.trim(),
      department: toUpperClean(editDepartment),
    });
    setEditingEmployee(null);
  };

  const activeModalEmployeeId = selectedEmployeeId || focusedEmployeeId;

  const handleCloseModal = () => {
    setSelectedEmployeeId(null);
    if (onClearFocusedEmployee) onClearFocusedEmployee();
  };

  const staffEmployees = useMemo(
    () => employees.filter((emp) => !isStockPlaceholderRecord(emp)),
    [employees]
  );

  const employeesByFilter = useMemo(() => {
    const grouped = {};
    for (const pill of FILTER_PILLS) {
      grouped[pill.id] = staffEmployees.filter((emp) =>
        matchesEmployeeFilter(emp, pill.id)
      );
    }
    return grouped;
  }, [staffEmployees]);

  const filteredEmployees = useMemo(() => {
    const baseList = employeesByFilter[activeFilter] || staffEmployees;
    const q = query.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter((emp) => getEmployeeSearchableText(emp).includes(q));
  }, [employeesByFilter, activeFilter, staffEmployees, query]);

  const selectedEmployee = useMemo(() => {
    if (!activeModalEmployeeId) return null;
    return employees.find((e) => e.id === activeModalEmployeeId) || null;
  }, [employees, activeModalEmployeeId]);

  const selectedEmployeeIndividualAssets = useMemo(() => {
    if (!selectedEmployee) return [];
    return assets.filter((a) => a.assignedTo === selectedEmployee.name);
  }, [assets, selectedEmployee]);

  const selectedEmployeeUnits = useMemo(() => {
    if (!selectedEmployee) return [];
    const targetId = toUpperClean(selectedEmployee.id);
    return assetUnits.filter(
      (u) => toUpperClean(u.assignedToEmployeeId) === targetId
    );
  }, [assetUnits, selectedEmployee]);

  const damageNotes = useMemo(
    () =>
      getPendingAndDamageNotes(staffEmployees).filter(
        (note) => note.type === 'damage'
      ),
    [staffEmployees]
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
            <span className="font-bold text-slate-900">
              {staffEmployees.length}
            </span>{' '}
            {staffEmployees.length === 1 ? 'employee' : 'employees'}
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

      {/* Pending / Damage Notes Highlight Strip (Staff Damage Flags Only) */}
      {damageNotes.length > 0 && (
        <div className="bg-[#FFF7ED] border border-[#FED7AA] rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#9A3412] shrink-0 uppercase">
            <AlertTriangle className="w-4 h-4 text-[#FF6B00] shrink-0" />
            <span>PENDING / DAMAGE NOTES:</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap flex-1">
            {damageNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => setSelectedEmployeeId(note.employeeId)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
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

      {/* Employees Table Card (Employee-Only View) */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="max-h-[calc(100vh-300px)] min-h-[340px] overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#FAFAFA] shadow-[inset_0_-1px_0_#E5E7EB]">
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5 min-w-[220px]">EMPLOYEE</th>
                <th className="py-3.5 px-4 whitespace-nowrap">EMPLOYEE ID</th>
                <th className="py-3.5 px-4 whitespace-nowrap">PHONE</th>
                <th className="py-3.5 px-4 whitespace-nowrap">DEPARTMENT</th>
                <th className="py-3.5 px-4 whitespace-nowrap">STATUS</th>
                <th className="py-3.5 px-5 text-right whitespace-nowrap">
                  ACTION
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

                  return (
                    <tr
                      key={emp.id}
                      onClick={() => setSelectedEmployeeId(emp.id)}
                      className="hover:bg-[#FFF7ED]/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border ${
                              emp.status === 'Flagged/Damage'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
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
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                          {toUpperClean(emp.id)}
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

                      <td className="py-3 px-4 whitespace-nowrap">
                        {emp.department ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold uppercase">
                            {toUpperClean(emp.department)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={emp.status} className="uppercase" />
                      </td>

                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {onQuickAssignEmployee && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onQuickAssignEmployee(emp.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] shadow-sm shadow-orange-500/15 transition-colors cursor-pointer"
                              title={`Assign asset to ${toUpperClean(displayName)}`}
                            >
                              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>Assign</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEmployeeId(emp.id);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#EA580C] bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA]/80 transition-colors cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5" />
                            <span>View assets</span>
                          </button>
                          {onUpdateEmployee && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditEmployee(emp);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                              title={`Edit ${toUpperClean(displayName)}`}
                              aria-label={`Edit ${toUpperClean(displayName)}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteEmployee && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEmployeeToDelete(emp);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title={`Delete ${toUpperClean(displayName)}`}
                              aria-label={`Delete ${toUpperClean(displayName)}`}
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
        assignedUnits={selectedEmployeeUnits}
        masterAssets={masterAssets}
        allAssetUnits={assetUnits}
        onClose={handleCloseModal}
        onUpdateEmployee={onUpdateEmployee}
        onAssignUnit={onAssignUnit}
        onReturnAllottedItem={onReturnAllottedItem}
        onMarkItemDamaged={onMarkItemDamaged}
        onGoToPurchases={onGoToPurchases}
      />

      {/* Quick Edit Employee Modal */}
      <Modal
        isOpen={Boolean(editingEmployee)}
        onClose={() => setEditingEmployee(null)}
        title="EDIT EMPLOYEE"
        subtitle={
          editingEmployee
            ? `Update profile details for ${editingEmployee.id}`
            : ''
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveEmployeeEdit} className="space-y-4">
          {editError && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {editError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              NAME <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="text"
              value={editName}
              onChange={(e) => {
                setEditName(e.target.value);
                if (editError) setEditError('');
              }}
              placeholder="e.g. MANISH RAWAT"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] uppercase"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              PHONE
            </label>
            <input
              type="text"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              placeholder="e.g. 9876543210"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              DEPARTMENT
            </label>
            <input
              type="text"
              value={editDepartment}
              onChange={(e) => setEditDepartment(e.target.value)}
              placeholder="e.g. TECHNOLOGY, SALES, MARKETING"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] uppercase"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditingEmployee(null)}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] rounded-lg shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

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
