import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  PackagePlus,
  RotateCcw,
  AlertTriangle,
  ShoppingCart,
  Lock,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import SearchableEmployeeSelect from '../components/SearchableEmployeeSelect';
import { getTodayISO } from '../data/seedData';
import {
  ALLOTMENT_CATEGORIES,
  getEmployeeAllottedCount,
  isStockPlaceholderRecord,
} from '../data/employeeAllotmentsData';
import { formatDisplayDate, toUpperClean } from '../utils/formatters';

function getUnitSeqNumber(unitId) {
  const match = /-U(\d+)$/i.exec(String(unitId || '').trim());
  return match ? parseInt(match[1], 10) : 0;
}

function mapUnitNameToCategoryKey(assetName) {
  const text = String(assetName || '').trim().toLowerCase();
  if (/laptop\s*charger/.test(text)) return 'laptopCharger';
  if (/mobile\s*charger/.test(text)) return 'mobileCharger';
  if (/mouse\s*pad/.test(text)) return 'mousePad';
  if (/earphone|headphone|hadephone/.test(text)) return 'earphone';
  if (/pentab/.test(text)) return 'pentab';
  if (/printer/.test(text)) return 'printer';
  if (/keyboard/.test(text)) return 'keyboard';
  if (/\blaptop\b|\bcomputer\b/.test(text)) return 'laptop';
  if (/\bmobile\b|\bphone\b/.test(text)) return 'mobile';
  if (/\bmouse\b/.test(text)) return 'mouse';
  return null;
}

function buildReturnOptionsForEmployee(emp, employeeUnits = []) {
  const options = [];
  const coveredUnitIds = new Set();
  const coveredAssetNames = new Set();
  const coveredCategories = new Set();

  // 1. Single source of truth: unique locked AssetUnits held by this employee
  const activeUnits = [...employeeUnits]
    .filter((u) => u && toUpperClean(u.status) !== 'AVAILABLE')
    .sort((a, b) => {
      const aCode = toUpperClean(a.assetId);
      const bCode = toUpperClean(b.assetId);
      if (aCode !== bCode) return aCode.localeCompare(bCode);
      return getUnitSeqNumber(a.unitId) - getUnitSeqNumber(b.unitId);
    });

  for (const unit of activeUnits) {
    const unitId = toUpperClean(unit.unitId);
    const assetName = toUpperClean(unit.assetName);
    const modelDetail = toUpperClean(unit.modelDetail);
    const unitStatus = toUpperClean(unit.status || 'ASSIGNED');

    coveredUnitIds.add(unitId);
    if (assetName) coveredAssetNames.add(assetName);
    const mappedCat = mapUnitNameToCategoryKey(assetName);
    if (mappedCat) coveredCategories.add(mappedCat);

    options.push({
      value: `unit::${unitId}`,
      source: 'unit',
      unitId,
      assetId: toUpperClean(unit.assetId),
      assetName,
      categoryKey: mappedCat || '',
      model: modelDetail || assetName,
      categoryLabel: assetName,
      employeeId: emp.id,
      employeeName: emp.name,
      qty: 1,
      label: `${unitId} · ${assetName}${
        modelDetail && modelDetail !== assetName ? ` (${modelDetail})` : ''
      } [${unitStatus}]`,
    });
  }

  // 2. Only include unmapped/legacy entries when ZERO matching locked AssetUnits exist for them
  const empAssets = emp?.assets || {};
  for (const cat of ALLOTMENT_CATEGORIES) {
    if (coveredCategories.has(cat.key)) continue;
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
        label: `${toUpperClean(cat.label)}: ${toUpperClean(item.model)}${
          qty > 1 ? ` (QTY: ${qty})` : ''
        } (LEGACY — NO UNIT ID)`,
      });
    }
  }

  for (const item of empAssets.custom || []) {
    if (!item || !item.model) continue;
    const cid = toUpperClean(item.id);
    const ccode = toUpperClean(item.code);
    const ccat = toUpperClean(item.category);
    const cmodel = toUpperClean(item.model);
    if (
      coveredUnitIds.has(cid) ||
      coveredUnitIds.has(ccode) ||
      coveredAssetNames.has(ccat) ||
      coveredAssetNames.has(cmodel)
    ) {
      continue;
    }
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
      label: `${ccat}: ${cmodel}${
        qty > 1 ? ` (QTY: ${qty})` : ''
      } (LEGACY — NO UNIT ID)`,
    });
  }

  (empAssets.additional || []).forEach((extra, idx) => {
    if (!extra) return;
    const cleanExtra = toUpperClean(extra);
    if (coveredAssetNames.has(cleanExtra)) return;
    options.push({
      value: `allotted::${emp.id}::additional::${idx}`,
      source: 'allotted',
      kind: 'additional',
      employeeId: emp.id,
      employeeName: emp.name,
      additionalIdx: idx,
      categoryLabel: 'Additional Gear',
      model: cleanExtra,
      qty: 1,
      label: `ADDITIONAL: ${cleanExtra} (LEGACY — NO UNIT ID)`,
    });
  });

  return options;
}

export default function AssignReturn({
  assets,
  masterAssets = [],
  assetUnits = [],
  employees,
  handovers,
  onSaveHandover,
  onAssignStockToEmployee,
  onReturnAllottedItem,
  onGoToPurchases,
  preselectedAssignEmployeeId = '',
  onConsumePreselectedAssignEmployee,
  preselectedAssignAssetId = '',
  preselectedAssignUnitId = '',
  onConsumePreselectedAssignAsset,
}) {
  // --- Card 1: Assign Asset State ---
  const [assignEmpId, setAssignEmpId] = useState(
    () => preselectedAssignEmployeeId || ''
  );
  const [assignAssetId, setAssignAssetId] = useState(
    () => preselectedAssignAssetId || ''
  );
  const [assignUnitId, setAssignUnitId] = useState(
    () => preselectedAssignUnitId || ''
  );
  const [assignQty, setAssignQty] = useState('1');
  const [assignDate, setAssignDate] = useState(() => getTodayISO());
  const [assignNotes, setAssignNotes] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assignSuccess, setAssignSuccess] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);

  // --- Card 2: Return Asset State ---
  const [returnEmpId, setReturnEmpId] = useState('');
  const [returnAssetKey, setReturnAssetKey] = useState('');
  const [returnQty, setReturnQty] = useState('1');
  const [returnCondition, setReturnCondition] = useState('AVAILABLE');
  const [returnDate, setReturnDate] = useState(() => getTodayISO());
  const [returnNotes, setReturnNotes] = useState('');
  const [returnError, setReturnError] = useState('');
  const [returnSuccess, setReturnSuccess] = useState('');

  useEffect(() => {
    if (!preselectedAssignEmployeeId) return;
    setAssignEmpId(preselectedAssignEmployeeId);
    setAssignError('');
    setAssignSuccess('');
    onConsumePreselectedAssignEmployee?.();
  }, [preselectedAssignEmployeeId, onConsumePreselectedAssignEmployee]);

  useEffect(() => {
    if (!preselectedAssignAssetId && !preselectedAssignUnitId) return;
    if (preselectedAssignAssetId) setAssignAssetId(preselectedAssignAssetId);
    if (preselectedAssignUnitId) {
      setAssignUnitId(preselectedAssignUnitId);
      setAssignQty('1');
    }
    setAssignError('');
    setAssignSuccess('');
    onConsumePreselectedAssignAsset?.();
  }, [
    preselectedAssignAssetId,
    preselectedAssignUnitId,
    onConsumePreselectedAssignAsset,
  ]);

  const staffEmployees = useMemo(
    () => employees.filter((e) => !isStockPlaceholderRecord(e)),
    [employees]
  );

  // Group AVAILABLE AssetUnits by MA-XX (strictly status === 'AVAILABLE' & unassigned, sorted numerically U01..U99)
  const availableUnitsByAsset = useMemo(() => {
    const map = new Map();
    for (const u of assetUnits) {
      if (
        toUpperClean(u.status) === 'AVAILABLE' &&
        !u.assignedToEmployeeId
      ) {
        const code = toUpperClean(u.assetId);
        if (!map.has(code)) map.set(code, []);
        map.get(code).push(u);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => getUnitSeqNumber(a.unitId) - getUnitSeqNumber(b.unitId));
    }
    return map;
  }, [assetUnits]);

  // Only list MA-XX assets where availableCount > 0 in the Assign dropdown
  const availableMasterAssets = useMemo(() => {
    return masterAssets.filter((m) => {
      const code = toUpperClean(m.assetId || m.id);
      return (availableUnitsByAsset.get(code) || []).length > 0;
    });
  }, [masterAssets, availableUnitsByAsset]);

  const outOfStockCount = Math.max(
    0,
    masterAssets.length - availableMasterAssets.length
  );

  const unitsByEmployeeId = useMemo(() => {
    const map = new Map();
    for (const u of assetUnits) {
      if (u.assignedToEmployeeId && u.status !== 'AVAILABLE') {
        const eid = toUpperClean(u.assignedToEmployeeId);
        if (!map.has(eid)) map.set(eid, []);
        map.get(eid).push(u);
      }
    }
    return map;
  }, [assetUnits]);

  const selectedMasterAsset = useMemo(() => {
    if (!assignAssetId) return null;
    return (
      masterAssets.find(
        (m) => toUpperClean(m.assetId || m.id) === toUpperClean(assignAssetId)
      ) || null
    );
  }, [masterAssets, assignAssetId]);

  const availableUnitsForSelected = useMemo(() => {
    if (!assignAssetId) return [];
    return availableUnitsByAsset.get(toUpperClean(assignAssetId)) || [];
  }, [availableUnitsByAsset, assignAssetId]);

  const availableCount = availableUnitsForSelected.length;
  const isOutOfStock = Boolean(selectedMasterAsset) && availableCount === 0;
  const parsedAssignQty = parseInt(assignQty, 10) || 1;
  const exceedsAvailable =
    Boolean(selectedMasterAsset) &&
    !isOutOfStock &&
    !assignUnitId &&
    parsedAssignQty > availableCount;

  // --- Derived Return Data ---
  const getReturnableCount = (emp) => {
    const empUnits = unitsByEmployeeId.get(toUpperClean(emp.id)) || [];
    const dedupOptions = buildReturnOptionsForEmployee(emp, empUnits);
    const dedupQty = dedupOptions.reduce((sum, o) => sum + (Number(o.qty) || 1), 0);
    const tracked = assets.filter(
      (a) => a.status === 'Assigned' && a.assignedTo === emp.name
    ).length;
    return dedupQty + tracked;
  };

  const employeesWithReturnables = useMemo(() => {
    return staffEmployees.filter((emp) => {
      const empUnits = unitsByEmployeeId.get(toUpperClean(emp.id)) || [];
      const hasAllotted =
        buildReturnOptionsForEmployee(emp, empUnits).length > 0;
      const hasTracked = assets.some(
        (a) => a.status === 'Assigned' && a.assignedTo === emp.name
      );
      return hasAllotted || hasTracked;
    });
  }, [staffEmployees, assets, unitsByEmployeeId]);

  const selectedReturnEmployee = useMemo(
    () => staffEmployees.find((e) => e.id === returnEmpId) || null,
    [staffEmployees, returnEmpId]
  );

  const selectedReturnOptionsAll = useMemo(() => {
    if (!selectedReturnEmployee) return [];
    const empUnits =
      unitsByEmployeeId.get(toUpperClean(selectedReturnEmployee.id)) || [];
    return buildReturnOptionsForEmployee(selectedReturnEmployee, empUnits);
  }, [selectedReturnEmployee, unitsByEmployeeId]);

  const returnUnitOptions = useMemo(
    () => selectedReturnOptionsAll.filter((o) => o.source === 'unit'),
    [selectedReturnOptionsAll]
  );

  const returnAllottedOptions = useMemo(
    () => selectedReturnOptionsAll.filter((o) => o.source === 'allotted'),
    [selectedReturnOptionsAll]
  );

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
      returnUnitOptions.find((o) => o.value === returnAssetKey) ||
      returnAllottedOptions.find((o) => o.value === returnAssetKey) ||
      returnIndividualOptions.find((o) => o.value === returnAssetKey) ||
      null
    );
  }, [
    returnUnitOptions,
    returnAllottedOptions,
    returnIndividualOptions,
    returnAssetKey,
  ]);

  const maxReturnQty = selectedReturnOption
    ? Math.max(1, Number(selectedReturnOption.qty) || 1)
    : 1;

  // --- Handler: Card 1 (Assign) ---
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    setAssignError('');
    setAssignSuccess('');

    const employee = staffEmployees.find((emp) => emp.id === assignEmpId);
    if (!employee) {
      setAssignError('Please select an employee.');
      return;
    }

    if (!selectedMasterAsset) {
      setAssignError('Please select an MA-XX asset from inventory.');
      return;
    }

    if (availableCount === 0) {
      setAssignError(
        `No AVAILABLE units left for ${toUpperClean(
          selectedMasterAsset.assetId || selectedMasterAsset.id
        )} (${toUpperClean(selectedMasterAsset.name)}). Log a purchase first.`
      );
      return;
    }

    const qtyToLock = assignUnitId ? 1 : parseInt(assignQty, 10);
    if (Number.isNaN(qtyToLock) || qtyToLock < 1) {
      setAssignError('Quantity must be at least 1.');
      return;
    }
    if (qtyToLock > availableCount) {
      setAssignError(
        `Only ${availableCount} AVAILABLE unit(s) for ${toUpperClean(
          selectedMasterAsset.assetId || selectedMasterAsset.id
        )}. Reduce quantity or log a purchase.`
      );
      return;
    }

    if (!assignDate) {
      setAssignError('Please select a date.');
      return;
    }

    setAssignBusy(true);
    try {
      const res = await onAssignStockToEmployee?.({
        employeeId: employee.id,
        employeeName: toUpperClean(employee.name),
        assetId: toUpperClean(
          selectedMasterAsset.assetId || selectedMasterAsset.id
        ),
        masterAssetId: toUpperClean(
          selectedMasterAsset.assetId || selectedMasterAsset.id
        ),
        assetName: toUpperClean(selectedMasterAsset.name),
        unitIds: assignUnitId ? [toUpperClean(assignUnitId)] : [],
        qty: qtyToLock,
        date: assignDate,
        notes: toUpperClean(assignNotes),
      });

      const lockedIds = (res?.lockedUnits || []).map((u) => u.unitId).join(', ');
      const remainingAfter = Math.max(0, availableCount - qtyToLock);
      setAssignSuccess(
        `LOCKED & ASSIGNED ${qtyToLock}× ${toUpperClean(
          selectedMasterAsset.name
        )}${lockedIds ? ` (${lockedIds})` : ''} TO ${toUpperClean(
          employee.name
        )} · ${remainingAfter} AVAILABLE REMAINING.`
      );
      setAssignUnitId('');
      setAssignQty('1');
      setAssignNotes('');
      if (remainingAfter === 0) {
        setAssignAssetId('');
      }
    } catch (err) {
      setAssignError(
        err?.message || 'Unable to assign unit. Please check available stock.'
      );
    } finally {
      setAssignBusy(false);
    }
  };

  // --- Handlers: Card 2 (Return) ---
  const handleReturnEmpChange = (nextEmpId) => {
    setReturnEmpId(nextEmpId);
    setReturnAssetKey('');
    setReturnQty('1');
    setReturnCondition('AVAILABLE');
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
      setReturnError('Please select an asset or unit to return.');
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

    if (selectedReturnOption.source === 'unit') {
      onReturnAllottedItem?.({
        employeeId: selectedReturnEmployee.id,
        employeeName: toUpperClean(selectedReturnEmployee.name),
        kind: 'unit',
        assetId: selectedReturnOption.assetId,
        unitIds: [selectedReturnOption.unitId],
        categoryKey: selectedReturnOption.categoryKey || '',
        categoryLabel: selectedReturnOption.assetName,
        model: toUpperClean(selectedReturnOption.model),
        qty: 1,
        returnStatus: returnCondition,
        date: returnDate,
        notes: toUpperClean(returnNotes),
      });

      setReturnSuccess(
        `RELEASED ${selectedReturnOption.unitId} (${toUpperClean(
          selectedReturnOption.assetName
        )}) FROM ${toUpperClean(
          selectedReturnEmployee.name
        )} → ${returnCondition}.`
      );
    } else if (selectedReturnOption.source === 'allotted') {
      onReturnAllottedItem?.({
        employeeId: selectedReturnEmployee.id,
        employeeName: toUpperClean(selectedReturnEmployee.name),
        kind: selectedReturnOption.kind,
        categoryKey: selectedReturnOption.categoryKey || '',
        categoryLabel: selectedReturnOption.categoryLabel,
        customId: selectedReturnOption.customId || '',
        additionalIdx: selectedReturnOption.additionalIdx,
        model: toUpperClean(selectedReturnOption.model),
        qty: parsedQty,
        returnStatus: returnCondition,
        date: returnDate,
        notes: toUpperClean(returnNotes),
      });

      setReturnSuccess(
        `RETURNED ${parsedQty}× ${toUpperClean(
          selectedReturnOption.model
        )} FROM ${toUpperClean(
          selectedReturnEmployee.name
        )} → ${returnCondition}.`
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
        `RETURNED ${toUpperClean(selectedReturnOption.assetName)} (${
          selectedReturnOption.assetId
        }) FROM ${toUpperClean(selectedReturnEmployee.name)} TO STOCK.`
      );
    }

    setReturnAssetKey('');
    setReturnQty('1');
    setReturnCondition('AVAILABLE');
    setReturnNotes('');
  };

  const totalReturnableForEmployee =
    returnUnitOptions.length +
    returnAllottedOptions.length +
    returnIndividualOptions.length;

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] transition-colors disabled:bg-slate-50 disabled:text-slate-400';

  return (
    <div className="space-y-6">
      {/* Side-by-Side Cards: Assign Asset + Return Asset */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Card 1: Assign Asset (Strict MA-XX Unit Lock) */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5] flex items-center justify-center shrink-0">
                <PackagePlus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 tracking-tight">
                  Assign asset
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lock an available unique unit to an employee (prevents double-assignment)
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] text-[11px] font-bold shrink-0">
              <Lock className="w-3 h-3" />
              <span>UNIT LOCK</span>
            </span>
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
                employees={staffEmployees}
                value={assignEmpId}
                onChange={(id) => {
                  setAssignEmpId(id);
                  setAssignError('');
                  setAssignSuccess('');
                }}
                placeholder="Search or select employee..."
              />
            </div>

            {/* MA-XX Asset Selector (strictly availableCount > 0) */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Asset (MA-XX) <span className="text-[#FF6B00]">*</span>
                </label>
                <div className="flex items-center gap-2">
                  {selectedMasterAsset && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums ${
                        availableCount > 0
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {availableCount} AVAILABLE
                    </span>
                  )}
                  {outOfStockCount > 0 && onGoToPurchases && (
                    <button
                      type="button"
                      onClick={() => onGoToPurchases(selectedMasterAsset || null)}
                      className="text-[11px] font-bold text-[#EA580C] hover:text-[#C2410C] hover:underline cursor-pointer"
                    >
                      + BUY STOCK ({outOfStockCount} OUT)
                    </button>
                  )}
                </div>
              </div>
              <select
                value={assignAssetId}
                onChange={(e) => {
                  setAssignAssetId(e.target.value);
                  setAssignUnitId('');
                  setAssignQty('1');
                  setAssignError('');
                  setAssignSuccess('');
                }}
                className={inputClass}
              >
                <option value="">
                  {availableMasterAssets.length === 0
                    ? 'No assets with AVAILABLE units — log a purchase first'
                    : 'Select available MA-XX asset...'}
                </option>
                {availableMasterAssets.map((m) => {
                  const code = toUpperClean(m.assetId || m.id);
                  const avail = (availableUnitsByAsset.get(code) || []).length;
                  return (
                    <option key={code} value={code}>
                      {code} · {toUpperClean(m.name)} — {avail} AVAILABLE
                    </option>
                  );
                })}
              </select>
              {availableMasterAssets.length === 0 && onGoToPurchases && (
                <div className="mt-2.5 flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  <span className="font-semibold">
                    No AVAILABLE units left across inventory.
                  </span>
                  <button
                    type="button"
                    onClick={() => onGoToPurchases(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs font-bold uppercase cursor-pointer shrink-0"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>GO TO PURCHASES</span>
                  </button>
                </div>
              )}
            </div>

            {/* Out-of-stock or insufficient-stock block banner with one-click Go to Purchases */}
            {(isOutOfStock || exceedsAvailable) && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold uppercase">
                      {isOutOfStock
                        ? `0 AVAILABLE UNITS FOR ${toUpperClean(
                            selectedMasterAsset.assetId || selectedMasterAsset.id
                          )}`
                        : `ONLY ${availableCount} AVAILABLE FOR ${toUpperClean(
                            selectedMasterAsset.assetId || selectedMasterAsset.id
                          )}`}
                    </p>
                    <p className="text-rose-700/90 mt-0.5">
                      {isOutOfStock ? (
                        <>
                          Every physical unit of{' '}
                          <strong>
                            {toUpperClean(selectedMasterAsset.name)}
                          </strong>{' '}
                          is currently assigned or in maintenance. Log a purchase
                          to add available units.
                        </>
                      ) : (
                        <>
                          Requested quantity ({parsedAssignQty}) exceeds
                          available units ({availableCount}). Reduce quantity or
                          log a purchase to add stock.
                        </>
                      )}
                    </p>
                  </div>
                </div>
                {onGoToPurchases && (
                  <button
                    type="button"
                    onClick={() => onGoToPurchases(selectedMasterAsset)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs font-bold uppercase tracking-wide whitespace-nowrap shadow-sm cursor-pointer shrink-0"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>GO TO PURCHASES</span>
                  </button>
                )}
              </div>
            )}

            {/* Optional Specific Unit ID + Quantity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Unique Unit ID
                  </label>
                  {selectedMasterAsset && availableCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                        assignUnitId
                          ? 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {assignUnitId ? 'MANUAL SELECT' : 'AUTO-PICK'}
                    </span>
                  )}
                </div>
                <select
                  value={assignUnitId}
                  disabled={!selectedMasterAsset || availableCount === 0}
                  onChange={(e) => {
                    setAssignUnitId(e.target.value);
                    if (e.target.value) setAssignQty('1');
                    setAssignError('');
                  }}
                  className={`${inputClass} font-mono text-xs`}
                >
                  <option value="">
                    {availableCount === 0
                      ? 'NO AVAILABLE UNITS'
                      : `AUTO-PICK NEXT AVAILABLE (${availableUnitsForSelected[0]?.unitId || '—'})`}
                  </option>
                  {availableUnitsForSelected.map((u) => (
                    <option key={u.unitId} value={u.unitId}>
                      MANUAL · {u.unitId} ({toUpperClean(u.location || 'STOCK')})
                    </option>
                  ))}
                </select>
                {selectedMasterAsset && availableCount > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500 font-medium">
                    {assignUnitId
                      ? `Manually locked to unit ${assignUnitId}.`
                      : `Auto-picks ${availableUnitsForSelected[0]?.unitId || 'next available unit'} on save.`}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Quantity
                  </label>
                  {selectedMasterAsset && availableCount > 0 && !assignUnitId && (
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      Max: {availableCount}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, availableCount)}
                  step="1"
                  disabled={
                    !selectedMasterAsset ||
                    availableCount === 0 ||
                    Boolean(assignUnitId)
                  }
                  value={assignUnitId ? '1' : assignQty}
                  onChange={(e) => {
                    setAssignQty(e.target.value);
                    setAssignError('');
                  }}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>

            {/* Date + Condition / Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Condition / Notes
                </label>
                <input
                  type="text"
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="e.g. ISSUED WITH CHARGER"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                disabled={assignBusy || isOutOfStock || exceedsAvailable}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] active:bg-[#C2410C] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                <span>{assignBusy ? 'Locking unit...' : 'Assign asset'}</span>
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
                  Release an employee&apos;s locked unit back to available stock or maintenance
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

            {/* Asset / Unit (strictly filtered to selected employee) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Assigned Unit / Asset <span className="text-emerald-600">*</span>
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
                    ? 'No allotted or locked units for this employee'
                    : 'Select unit or item to return...'}
                </option>
                {returnUnitOptions.length > 0 && (
                  <optgroup label="Assigned Unique Units (Locked Unit IDs)">
                    {returnUnitOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {returnAllottedOptions.length > 0 && (
                  <optgroup label="Legacy / Unmapped Items (No Unit ID)">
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

            {/* Return Condition + Quantity + Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Return Status
                </label>
                <select
                  value={returnCondition}
                  onChange={(e) => setReturnCondition(e.target.value)}
                  className={inputClass}
                >
                  <option value="AVAILABLE">AVAILABLE (STOCK)</option>
                  <option value="REPAIR">REPAIR</option>
                  <option value="DAMAGED">DAMAGED</option>
                </select>
              </div>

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
                placeholder="e.g. GOOD CONDITION, RETURNED TO STORE"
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
              Complete log of unit locks, assignments, and stock returns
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
