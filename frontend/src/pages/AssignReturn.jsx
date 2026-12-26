import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  PackagePlus,
  RotateCcw,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import SearchableEmployeeSelect from '../components/SearchableEmployeeSelect';
import { getTodayISO } from '../data/seedData';
import {
  ALLOTMENT_CATEGORIES,
  getEmployeeAllottedCount,
} from '../data/employeeAllotmentsData';
import { formatDisplayDate, toUpperClean } from '../utils/formatters';

function buildReturnOptionsForEmployee(emp) {
  const options = [];
  const empAssets = emp?.assets || {};

  for (const cat of ALLOTMENT_CATEGORIES) {
    const item = empAssets[cat.key];
    if (item && item.model) {
      const qty = Math.max(1, Number(item.qty) || 1);
      options.push({
        value: `allotted::${emp.id}::standard::${cat.key}`,
        source: 'allotted',
        kind: 'standard',
        employeeId: emp.id,
        employeeName: emp.name,
        categoryKey: cat.key,
        categoryLabel: cat.label,
        model: item.model,
        qty,
        label: `${cat.label}: ${item.model}${qty > 1 ? ` (Qty: ${qty})` : ''}`,
      });
    }
  }

  for (const item of empAssets.custom || []) {
    if (item && item.model) {
      const qty = Math.max(1, Number(item.qty) || 1);
      options.push({
        value: `allotted::${emp.id}::custom::${item.id}`,
        source: 'allotted',
        kind: 'custom',
        employeeId: emp.id,
        employeeName: emp.name,
        customId: item.id,
        categoryLabel: item.category,
        model: item.model,
        qty,
        label: `${item.category}: ${item.model}${qty > 1 ? ` (Qty: ${qty})` : ''}`,
      });
    }
  }

  (empAssets.additional || []).forEach((extra, idx) => {
    if (extra) {
      options.push({
        value: `allotted::${emp.id}::additional::${idx}`,
        source: 'allotted',
        kind: 'additional',
        employeeId: emp.id,
        employeeName: emp.name,
        additionalIdx: idx,
        categoryLabel: 'Additional Gear',
        model: extra,
        qty: 1,
        label: `Additional: ${extra}`,
      });
    }
  });

  return options;
}

export default function AssignReturn({
  assets,
  employees,
  handovers,
  onSaveHandover,
  onAssignStockToEmployee,
  onReturnAllottedItem,
  preselectedAssignEmployeeId = '',
  onConsumePreselectedAssignEmployee,
}) {
  // --- Card 1: Assign Asset State ---
  const [assignEmpId, setAssignEmpId] = useState(
    () => preselectedAssignEmployeeId || ''
  );
  const [assignAssetName, setAssignAssetName] = useState('');
  const [assignCategory, setAssignCategory] = useState('');
  const [assignQty, setAssignQty] = useState('1');
  const [assignDate, setAssignDate] = useState(() => getTodayISO());
  const [assignNotes, setAssignNotes] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assignSuccess, setAssignSuccess] = useState('');

  useEffect(() => {
    if (!preselectedAssignEmployeeId) return;
    setAssignEmpId(preselectedAssignEmployeeId);
    setAssignError('');
    setAssignSuccess('');
    onConsumePreselectedAssignEmployee?.();
  }, [preselectedAssignEmployeeId, onConsumePreselectedAssignEmployee]);

  // --- Card 2: Return Asset State ---
  const [returnEmpId, setReturnEmpId] = useState('');
  const [returnAssetKey, setReturnAssetKey] = useState('');
  const [returnQty, setReturnQty] = useState('1');
  const [returnDate, setReturnDate] = useState(() => getTodayISO());
  const [returnNotes, setReturnNotes] = useState('');
  const [returnError, setReturnError] = useState('');
  const [returnSuccess, setReturnSuccess] = useState('');

  // --- Derived Return Data ---
  const getReturnableCount = (emp) => {
    const allotted = getEmployeeAllottedCount(emp);
    const tracked = assets.filter(
      (a) => a.status === 'Assigned' && a.assignedTo === emp.name
    ).length;
    return allotted + tracked;
  };

  const employeesWithReturnables = useMemo(() => {
    return employees.filter((emp) => {
      const hasAllotted = buildReturnOptionsForEmployee(emp).length > 0;
      const hasTracked = assets.some(
        (a) => a.status === 'Assigned' && a.assignedTo === emp.name
      );
      return hasAllotted || hasTracked;
    });
  }, [employees, assets]);

  const selectedReturnEmployee = useMemo(
    () => employees.find((e) => e.id === returnEmpId) || null,
    [employees, returnEmpId]
  );

  const returnAllottedOptions = useMemo(() => {
    if (!selectedReturnEmployee) return [];
    return buildReturnOptionsForEmployee(selectedReturnEmployee);
  }, [selectedReturnEmployee]);

  const returnIndividualOptions = useMemo(() => {
    if (!selectedReturnEmployee) return [];
    return assets
      .filter(
        (a) =>
          a.status === 'Assigned' &&
          a.assignedTo === selectedReturnEmployee.name
      )
      .map((asset) => ({
        value: `individual::${asset.id}`,
        source: 'individual',
        assetId: asset.id,
        assetName: asset.name,
        category: asset.category,
        employeeName: asset.assignedTo || '',
        qty: 1,
        label: `${asset.id} • ${asset.name}`,
      }));
  }, [assets, selectedReturnEmployee]);

  const selectedReturnOption = useMemo(() => {
    return (
      returnAllottedOptions.find((o) => o.value === returnAssetKey) ||
      returnIndividualOptions.find((o) => o.value === returnAssetKey) ||
      null
    );
  }, [returnAllottedOptions, returnIndividualOptions, returnAssetKey]);

  const maxReturnQty = selectedReturnOption
    ? Math.max(1, Number(selectedReturnOption.qty) || 1)
    : 1;

  // --- Handler: Card 1 (Assign) ---
  const handleAssignSubmit = (e) => {
    e.preventDefault();
    setAssignError('');
    setAssignSuccess('');

    const employee = employees.find((emp) => emp.id === assignEmpId);
    if (!employee) {
      setAssignError('Please select an employee.');
      return;
    }

    const trimmedAssetName = toUpperClean(assignAssetName);
    if (!trimmedAssetName) {
      setAssignError('Please enter an asset name.');
      return;
    }

    const parsedQty = parseInt(assignQty, 10);
    if (Number.isNaN(parsedQty) || parsedQty < 1) {
      setAssignError('Quantity must be at least 1.');
      return;
    }

    if (!assignDate) {
      setAssignError('Please select a date.');
      return;
    }

    onAssignStockToEmployee?.({
      employeeId: employee.id,
      employeeName: toUpperClean(employee.name),
      assetName: trimmedAssetName,
      category: toUpperClean(assignCategory),
      qty: parsedQty,
      date: assignDate,
      notes: toUpperClean(assignNotes),
    });

    setAssignSuccess(
      `Assigned ${parsedQty}× ${trimmedAssetName} to ${toUpperClean(employee.name)} — saved to allotments & Handover History.`
    );
    setAssignAssetName('');
    setAssignCategory('');
    setAssignQty('1');
    setAssignNotes('');
  };

  // --- Handlers: Card 2 (Return) ---
  const handleReturnEmpChange = (nextEmpId) => {
    setReturnEmpId(nextEmpId);
    setReturnAssetKey('');
    setReturnQty('1');
    setReturnError('');
    setReturnSuccess('');
  };

  const handleReturnAssetChange = (nextKey) => {
    setReturnAssetKey(nextKey);
    setReturnQty('1');
    setReturnError('');
    setReturnSuccess('');
  };

  const handleReturnSubmit = (e) => {
    e.preventDefault();
    setReturnError('');
    setReturnSuccess('');

    if (!selectedReturnEmployee) {
      setReturnError('Please select an employee.');
      return;
    }
    if (!selectedReturnOption) {
      setReturnError('Please select an asset to return.');
      return;
    }
    if (!returnDate) {
      setReturnError('Please select a date.');
      return;
    }

    const parsedQty = parseInt(returnQty, 10);
    if (Number.isNaN(parsedQty) || parsedQty < 1 || parsedQty > maxReturnQty) {
      setReturnError(`Quantity must be between 1 and ${maxReturnQty}.`);
      return;
    }

    if (selectedReturnOption.source === 'allotted') {
      const res = onReturnAllottedItem?.({
        employeeId: selectedReturnEmployee.id,
        employeeName: toUpperClean(selectedReturnEmployee.name),
        kind: selectedReturnOption.kind,
        categoryKey: selectedReturnOption.categoryKey || '',
        categoryLabel: selectedReturnOption.categoryLabel,
        customId: selectedReturnOption.customId || '',
        additionalIdx: selectedReturnOption.additionalIdx,
        model: toUpperClean(selectedReturnOption.model),
        qty: parsedQty,
        date: returnDate,
        notes: toUpperClean(returnNotes),
      });

      setReturnSuccess(
        res?.matchedName
          ? `Returned ${parsedQty}× ${toUpperClean(selectedReturnOption.model)} from ${toUpperClean(selectedReturnEmployee.name)} to Stock (${toUpperClean(res.matchedName)}).`
          : `Returned ${parsedQty}× ${toUpperClean(selectedReturnOption.model)} from ${toUpperClean(selectedReturnEmployee.name)} to Stock.`
      );
    } else {
      onSaveHandover({
        action: 'Return asset',
        employeeId: selectedReturnEmployee.id,
        employeeName: toUpperClean(selectedReturnEmployee.name),
        assetId: selectedReturnOption.assetId,
        assetName: toUpperClean(selectedReturnOption.assetName),
        category: toUpperClean(selectedReturnOption.category),
        qty: 1,
        date: returnDate,
        notes: toUpperClean(returnNotes),
      });

      setReturnSuccess(
        `Returned ${toUpperClean(selectedReturnOption.assetName)} (${selectedReturnOption.assetId}) from ${toUpperClean(selectedReturnEmployee.name)} to Stock.`
      );
    }

    setReturnAssetKey('');
    setReturnQty('1');
    setReturnNotes('');
  };

  const totalReturnableForEmployee =
    returnAllottedOptions.length + returnIndividualOptions.length;

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] transition-colors disabled:bg-slate-50 disabled:text-slate-400';

  return (
    <div className="space-y-6">
      {/* Side-by-Side Cards: Assign Asset + Return Asset */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Card 1: Assign Asset */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5] flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Assign asset
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Assign equipment directly to an employee&apos;s allotment register
              </p>
            </div>
          </div>

          {assignError && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {assignError}
            </div>
          )}

          {assignSuccess && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{assignSuccess}</span>
            </div>
          )}

          <form onSubmit={handleAssignSubmit} className="space-y-4">
            {/* Employee */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Employee <span className="text-[#FF6B00]">*</span>
              </label>
              <SearchableEmployeeSelect
                employees={employees}
                value={assignEmpId}
                onChange={(id) => {
                  setAssignEmpId(id);
                  setAssignError('');
                  setAssignSuccess('');
                }}
                placeholder="Search or select employee..."
              />
            </div>

            {/* Asset Name + Category / Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Asset Name <span className="text-[#FF6B00]">*</span>
                </label>
                <input
                  type="text"
                  value={assignAssetName}
                  onChange={(e) => {
                    setAssignAssetName(e.target.value);
                    if (assignError) setAssignError('');
                  }}
                  placeholder="e.g. Laptop, Mouse, Earphone & Headphone"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Category / Type
                </label>
                <input
                  type="text"
                  value={assignCategory}
                  onChange={(e) => setAssignCategory(e.target.value)}
                  placeholder="e.g. Laptop, Mobile, Charger, Mouse, Accessory"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Quantity + Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={assignQty}
                  onChange={(e) => setAssignQty(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  value={assignDate}
                  onChange={(e) => setAssignDate(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>

            {/* Condition / Notes */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Condition / Notes
              </label>
              <input
                type="text"
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder="e.g. Issued with charger"
                className={inputClass}
              />
            </div>

            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] active:bg-[#C2410C] text-white text-sm font-semibold shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                <span>Assign asset</span>
              </button>
            </div>
          </form>
        </section>

        {/* Card 2: Return Asset */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 tracking-tight">
                  Return asset
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Return an employee&apos;s allotted or tracked item back to stock
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-bold tabular-nums shrink-0">
              {employeesWithReturnables.length} staff holding
            </span>
          </div>

          {returnError && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {returnError}
            </div>
          )}

          {returnSuccess && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{returnSuccess}</span>
            </div>
          )}

          <form onSubmit={handleReturnSubmit} className="space-y-4">
            {/* Employee */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Employee <span className="text-emerald-600">*</span>
              </label>
              <SearchableEmployeeSelect
                employees={employeesWithReturnables}
                value={returnEmpId}
                onChange={handleReturnEmpChange}
                placeholder="Search employee with allotted items..."
                emptyText="No employees currently holding assets"
                countLookup={getReturnableCount}
              />
            </div>

            {/* Asset (strictly filtered to selected employee) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Asset <span className="text-emerald-600">*</span>
              </label>
              <select
                value={returnAssetKey}
                disabled={!selectedReturnEmployee}
                onChange={(e) => handleReturnAssetChange(e.target.value)}
                className={inputClass}
              >
                <option value="">
                  {!selectedReturnEmployee
                    ? 'Select an employee first...'
                    : totalReturnableForEmployee === 0
                    ? 'No allotted or tracked items for this employee'
                    : 'Select item to return to stock...'}
                </option>
                {returnAllottedOptions.length > 0 && (
                  <optgroup label="Employee Allotted Assets">
                    {returnAllottedOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {returnIndividualOptions.length > 0 && (
                  <optgroup label="Individual Tracked Assets">
                    {returnIndividualOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {/* Quantity + Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Quantity
                  </label>
                  {selectedReturnOption && maxReturnQty > 1 && (
                    <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                      Max: {maxReturnQty}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  max={maxReturnQty}
                  step="1"
                  value={returnQty}
                  disabled={!selectedReturnOption || maxReturnQty <= 1}
                  onChange={(e) => setReturnQty(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>

            {/* Condition / Notes */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Condition / Notes
              </label>
              <input
                type="text"
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
                placeholder="e.g. Good condition, returned to store"
                className={inputClass}
              />
            </div>

            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 active:bg-slate-900 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Return asset</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Handover History Table */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Handover history
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete log of asset assignments and stock returns
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {handovers.length} {handovers.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5">Date</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Asset</th>
                <th className="py-3.5 px-4">Employee</th>
                <th className="py-3.5 px-5">Condition / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {handovers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 px-5 text-center">
                    <div className="w-11 h-11 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                      <History className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      No handover history yet
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Assignments and returns saved above (or from Employees) will appear here.
                    </p>
                  </td>
                </tr>
              ) : (
                handovers.map((record) => (
                  <tr
                    key={record.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3.5 px-5 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDisplayDate(record.date)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={record.action} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-semibold text-slate-900">
                        {toUpperClean(record.assetName)}
                      </span>{' '}
                      {record.assetId && (
                        <span className="font-mono text-xs text-slate-500">
                          ({record.assetId})
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                      {toUpperClean(record.employeeName)}
                    </td>
                    <td className="py-3.5 px-5 text-slate-600">
                      {toUpperClean(record.notes) || (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
