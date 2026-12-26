import React, { useEffect, useMemo, useState } from 'react';
import {
  Wrench,
  Plus,
  CheckCircle2,
  Pencil,
  Trash2,
  AlertTriangle,
  Archive,
  ArrowUpRight,
} from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import SearchableEmployeeSelect from '../components/SearchableEmployeeSelect';
import { getTodayISO, MAINTENANCE_STATUSES } from '../data/seedData';
import {
  ALLOTMENT_CATEGORIES,
  getEmployeeAllottedCount,
  getPendingAndDamageNotes,
} from '../data/employeeAllotmentsData';
import { formatDisplayDate, formatINR, toUpperClean } from '../utils/formatters';

function buildEmployeeAllottedOptions(emp) {
  const options = [];
  const empAssets = emp?.assets || {};

  for (const cat of ALLOTMENT_CATEGORIES) {
    const item = empAssets[cat.key];
    if (item && item.model) {
      const qty = Math.max(1, Number(item.qty) || 1);
      options.push({
        value: `allotted::standard::${cat.key}`,
        source: 'employee-allotment',
        kind: 'standard',
        categoryKey: cat.key,
        categoryLabel: cat.label,
        model: item.model,
        label: `${cat.label}: ${item.model}${qty > 1 ? ` (Qty: ${qty})` : ''}`,
      });
    }
  }

  for (const item of empAssets.custom || []) {
    if (item && item.model) {
      const qty = Math.max(1, Number(item.qty) || 1);
      options.push({
        value: `allotted::custom::${item.id}`,
        source: 'employee-allotment',
        kind: 'custom',
        customId: item.id,
        categoryLabel: item.category,
        model: item.model,
        label: `${item.category}: ${item.model}${qty > 1 ? ` (Qty: ${qty})` : ''}`,
      });
    }
  }

  (empAssets.additional || []).forEach((extra, idx) => {
    if (extra) {
      options.push({
        value: `allotted::additional::${idx}`,
        source: 'employee-allotment',
        kind: 'additional',
        additionalIdx: idx,
        categoryLabel: 'Additional Gear',
        model: extra,
        label: `Additional: ${extra}`,
      });
    }
  });

  return options;
}

export default function Maintenance({
  assets,
  employees = [],
  records,
  onAddMaintenance,
  onMarkItemDamaged,
  onUpdateMaintenance,
  onDeleteMaintenance,
  onInspectEmployee,
  isModalOpen,
  onOpenModal,
  onCloseModal,
}) {
  const [editingRecord, setEditingRecord] = useState(null);
  const [recordToDelete, setRecordToDelete] = useState(null);

  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [selectedAssetKey, setSelectedAssetKey] = useState('');
  const [date, setDate] = useState(() => getTodayISO());
  const [issue, setIssue] = useState('');
  const [cost, setCost] = useState('');
  const [status, setStatus] = useState('Repair');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const modalVisible = isModalOpen || Boolean(editingRecord);

  const getEmployeeAssetCount = (emp) => {
    const allotted = getEmployeeAllottedCount(emp);
    const tracked = assets.filter((a) => a.assignedTo === emp.name).length;
    return allotted + tracked;
  };

  const employeesWithAssets = useMemo(() => {
    return employees.filter((emp) => {
      const hasAllotted = buildEmployeeAllottedOptions(emp).length > 0;
      const hasTracked = assets.some((a) => a.assignedTo === emp.name);
      return hasAllotted || hasTracked;
    });
  }, [employees, assets]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmpId) || null,
    [employees, selectedEmpId]
  );

  const employeeAllottedOptions = useMemo(() => {
    if (!selectedEmployee) return [];
    return buildEmployeeAllottedOptions(selectedEmployee);
  }, [selectedEmployee]);

  const employeeTrackedOptions = useMemo(() => {
    if (!selectedEmployee) return [];
    return assets
      .filter((a) => a.assignedTo === selectedEmployee.name)
      .map((a) => ({
        value: `tracked::${a.id}`,
        source: 'tracked-asset',
        assetId: a.id,
        assetName: a.name,
        categoryLabel: a.category,
        label: `${a.id} • ${a.name} (${a.category})`,
      }));
  }, [assets, selectedEmployee]);

  const selectedAssetOption = useMemo(() => {
    return (
      employeeAllottedOptions.find((o) => o.value === selectedAssetKey) ||
      employeeTrackedOptions.find((o) => o.value === selectedAssetKey) ||
      null
    );
  }, [employeeAllottedOptions, employeeTrackedOptions, selectedAssetKey]);

  useEffect(() => {
    if (editingRecord) {
      setSelectedEmpId(editingRecord.employeeId || '');
      setSelectedAssetKey('');
      setDate(editingRecord.date || getTodayISO());
      setIssue(editingRecord.issue || '');
      setCost(String(editingRecord.cost ?? 0));
      setStatus(editingRecord.status || 'Repair');
      setNotes(editingRecord.notes || '');
      setError('');
    } else if (isModalOpen) {
      setSelectedEmpId('');
      setSelectedAssetKey('');
      setDate(getTodayISO());
      setIssue('');
      setCost('');
      setStatus('Repair');
      setNotes('');
      setError('');
    }
  }, [isModalOpen, editingRecord]);

  const totalMaintenanceCost = records.reduce(
    (sum, r) => sum + (Number(r.cost) || 0),
    0
  );

  const openCount = records.filter((r) => r.status !== 'Completed').length;

  const pendingNotes = useMemo(
    () =>
      getPendingAndDamageNotes(employees).filter(
        (note) => note.type === 'damage'
      ),
    [employees]
  );

  const closeAnyModal = () => {
    setEditingRecord(null);
    onCloseModal();
  };

  const handleEmployeeChange = (nextEmpId) => {
    setSelectedEmpId(nextEmpId);
    setSelectedAssetKey('');
    if (error) setError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!issue.trim()) {
      setError('Please describe the issue.');
      return;
    }
    const numericCost = cost === '' ? 0 : Number(cost);
    if (Number.isNaN(numericCost) || numericCost < 0) {
      setError('Please enter a valid repair cost.');
      return;
    }

    if (editingRecord) {
      onUpdateMaintenance?.(editingRecord.id, {
        date: date || getTodayISO(),
        issue: toUpperClean(issue),
        cost: numericCost,
        status,
        notes: toUpperClean(notes),
      });
      closeAnyModal();
      return;
    }

    if (!selectedEmployee) {
      setError('Please select an employee.');
      return;
    }
    if (!selectedAssetOption) {
      setError('Please select one of this employee’s allotted assets.');
      return;
    }

    if (selectedAssetOption.source === 'employee-allotment') {
      if (status === 'Damaged' && onMarkItemDamaged) {
        onMarkItemDamaged({
          employeeId: selectedEmployee.id,
          employeeName: toUpperClean(selectedEmployee.name),
          kind: selectedAssetOption.kind,
          categoryKey: selectedAssetOption.categoryKey || '',
          categoryLabel: selectedAssetOption.categoryLabel,
          customId: selectedAssetOption.customId || '',
          additionalIdx: selectedAssetOption.additionalIdx,
          model: toUpperClean(selectedAssetOption.model),
          date: date || getTodayISO(),
          issue: toUpperClean(issue),
          status: 'Damaged',
          cost: numericCost,
          removeFromActiveUse: true,
          notes: toUpperClean(notes),
        });
      } else {
        onAddMaintenance({
          date: date || getTodayISO(),
          employeeId: selectedEmployee.id,
          employeeName: toUpperClean(selectedEmployee.name),
          assetId: selectedEmployee.id,
          assetName: toUpperClean(
            `${selectedAssetOption.categoryLabel} — ${selectedAssetOption.model}`
          ),
          source: 'employee-allotment',
          targetKind: selectedAssetOption.kind,
          targetCategoryKey: selectedAssetOption.categoryKey || '',
          targetCustomId: selectedAssetOption.customId || '',
          issue: toUpperClean(issue),
          cost: numericCost,
          status,
          notes: toUpperClean(notes),
        });
      }
    } else {
      onAddMaintenance({
        date: date || getTodayISO(),
        employeeId: selectedEmployee.id,
        employeeName: toUpperClean(selectedEmployee.name),
        assetId: selectedAssetOption.assetId,
        assetName: toUpperClean(selectedAssetOption.assetName),
        source: 'tracked-asset',
        issue: toUpperClean(issue),
        cost: numericCost,
        status,
        notes: toUpperClean(notes),
      });
    }

    closeAnyModal();
  };

  const totalAssetsForEmployee =
    employeeAllottedOptions.length + employeeTrackedOptions.length;

  const inputClass =
    'w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] transition-colors disabled:bg-slate-50 disabled:text-slate-400';

  return (
    <div className="space-y-5">
      {/* Summary Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Maintenance &amp; Repair Log
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track hardware faults, resolve staff damage flags, and monitor repair costs.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs sm:text-sm flex-wrap">
          <div className="text-slate-500 tabular-nums">
            Records:{' '}
            <span className="font-bold text-slate-900">{records.length}</span>
          </div>
          <div className="h-4 w-px bg-slate-200" />
          <div className="text-slate-500 tabular-nums">
            Open:{' '}
            <span className="font-bold text-[#EA580C]">{openCount}</span>
          </div>
          <div className="h-4 w-px bg-slate-200" />
          <div className="text-slate-500 tabular-nums">
            Total Spend:{' '}
            <span className="font-bold text-slate-900">
              {formatINR(totalMaintenanceCost)}
            </span>
          </div>
        </div>
      </div>

      {/* Pending / Damage Notes from Staff Register */}
      {pendingNotes.length > 0 && (
        <div className="bg-[#FFF7ED] border border-[#FED7AA] rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#9A3412] shrink-0">
            <AlertTriangle className="w-4 h-4 text-[#FF6B00] shrink-0" />
            <span>Pending / Damage Notes ({pendingNotes.length}):</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap flex-1">
            {pendingNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => onInspectEmployee?.(note.employeeId)}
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
                <ArrowUpRight className="w-3 h-3 opacity-70 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Table Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5">Date</th>
                <th className="py-3.5 px-4">Asset</th>
                <th className="py-3.5 px-4">Issue</th>
                <th className="py-3.5 px-4 text-right">Repair Cost</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Notes</th>
                <th className="py-3.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 px-5 text-center">
                    <div className="w-12 h-12 mx-auto rounded-full bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5] flex items-center justify-center mb-3">
                      <Wrench className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      No maintenance records
                    </p>
                    <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                      Log a repair here or mark an employee&apos;s item as damaged from Employees.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenModal}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs font-semibold shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Log repair</span>
                    </button>
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const isCompleted = rec.status === 'Completed';
                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-5 text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(rec.date)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div>
                          <span className="font-semibold text-slate-900">
                            {toUpperClean(rec.assetName)}
                          </span>{' '}
                          {rec.assetId && (
                            <span className="font-mono text-xs text-slate-500">
                              ({rec.assetId})
                            </span>
                          )}
                        </div>
                        {rec.employeeName && (
                          <p className="text-xs text-slate-500 mt-0.5">
                            Staff:{' '}
                            <span className="font-medium text-slate-700">
                              {toUpperClean(rec.employeeName)}
                            </span>
                            {rec.employeeId ? ` (${rec.employeeId})` : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-800">
                        {toUpperClean(rec.issue)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatINR(rec.cost)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge status={rec.status} />
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-[240px] truncate">
                        {toUpperClean(rec.notes) || (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!isCompleted && onUpdateMaintenance && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateMaintenance(rec.id, {
                                  status: 'Completed',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 transition-colors cursor-pointer"
                              title="Mark Resolved / Completed"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Resolve</span>
                            </button>
                          )}
                          {onUpdateMaintenance && (
                            <button
                              type="button"
                              onClick={() => setEditingRecord(rec)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                              title="Edit record"
                              aria-label="Edit maintenance record"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteMaintenance && (
                            <button
                              type="button"
                              onClick={() => setRecordToDelete(rec)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete record"
                              aria-label="Delete maintenance record"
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

      {/* Add / Edit Repair Modal */}
      <Modal
        isOpen={modalVisible}
        onClose={closeAnyModal}
        title={editingRecord ? 'Edit Maintenance Record' : 'Log Repair'}
        subtitle={
          editingRecord
            ? `Update status, cost, or notes for ${editingRecord.assetName}. Marking Completed clears employee damage flags.`
            : 'Select an employee first, then choose from their allotted office assets.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* Employee Picker (Add mode only) */}
          {!editingRecord && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Employee <span className="text-[#FF6B00]">*</span>
              </label>
              <SearchableEmployeeSelect
                employees={employeesWithAssets}
                value={selectedEmpId}
                onChange={handleEmployeeChange}
                placeholder="Search employee (e.g. DILSHAD, EMP-023)..."
                emptyText="No employees currently holding assets"
                countLookup={getEmployeeAssetCount}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {editingRecord ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Asset
                </label>
                <input
                  type="text"
                  value={editingRecord.assetName}
                  disabled
                  className={`${inputClass} bg-slate-50 text-slate-500`}
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Asset <span className="text-[#FF6B00]">*</span>
                </label>
                <select
                  value={selectedAssetKey}
                  disabled={!selectedEmployee}
                  onChange={(e) => {
                    setSelectedAssetKey(e.target.value);
                    if (error) setError('');
                  }}
                  className={inputClass}
                >
                  <option value="">
                    {!selectedEmployee
                      ? 'Select an employee first...'
                      : totalAssetsForEmployee === 0
                      ? 'No allotted or tracked assets'
                      : 'Select employee’s asset...'}
                  </option>
                  {employeeAllottedOptions.length > 0 && (
                    <optgroup label="Employee Allotted Assets">
                      {employeeAllottedOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {employeeTrackedOptions.length > 0 && (
                    <optgroup label="Individual Tracked Assets">
                      {employeeTrackedOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Issue <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="text"
              value={issue}
              onChange={(e) => {
                setIssue(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Display flickering, battery replacement"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Repair Cost (₹)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="e.g. 1200"
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className={inputClass}
              >
                {MAINTENANCE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Service center details, warranty claim info, or remarks..."
              className={inputClass}
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={closeAnyModal}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] rounded-lg shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
            >
              {editingRecord ? 'Update Record' : 'Save Record'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Maintenance Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(recordToDelete)}
        onClose={() => setRecordToDelete(null)}
        onConfirm={() => {
          if (recordToDelete && onDeleteMaintenance) {
            onDeleteMaintenance(recordToDelete.id);
          }
        }}
        title="Delete Maintenance Record"
        message={
          recordToDelete
            ? `Are you sure you want to delete the maintenance log for "${recordToDelete.assetName}"?`
            : ''
        }
        confirmLabel="Delete Record"
      />
    </div>
  );
}
