import React, { useMemo, useState } from 'react';
import {
  Package,
  UserCheck,
  CheckCircle2,
  Wrench,
  Users,
  ArrowRight,
  ArrowLeft,
  PlusCircle,
  UserPlus,
  ArrowLeftRight,
  Building2,
  ArrowUpRight,
  AlertTriangle,
  Archive,
} from 'lucide-react';
import KpiCard from '../components/KpiCard';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import {
  LOCATION_COLUMNS,
  getAssetTotal,
  getAssetTotalAmount,
} from '../data/masterAssetsData';
import {
  ALLOTMENT_CATEGORIES,
  getEmployeeAllottedCount,
  getPendingAndDamageNotes,
  isStockPlaceholderRecord,
  splitEmployeeNameAndTag,
} from '../data/employeeAllotmentsData';
import { formatINR, getInitials, toUpperClean } from '../utils/formatters';

export default function Dashboard({
  assets,
  masterAssets = [],
  employees = [],
  maintenance = [],
  purchases = [],
  onNavigate,
  onSelectOffice,
  onOpenEmployees,
  onInspectEmployee,
  onOpenAddAsset,
  onOpenAddEmployee,
}) {
  const [allottedModalOpen, setAllottedModalOpen] = useState(false);
  const [selectedCategoryKey, setSelectedCategoryKey] = useState(null);

  const handleCloseAllottedModal = () => {
    setAllottedModalOpen(false);
    setSelectedCategoryKey(null);
  };
  const staffEmployees = useMemo(
    () => employees.filter((emp) => !isStockPlaceholderRecord(emp)),
    [employees]
  );

  const stats = useMemo(() => {
    const trackedTotal = assets.length;
    const trackedAssigned = assets.filter((a) => a.status === 'Assigned').length;
    const trackedAvailable = assets.filter((a) => a.status === 'Available').length;
    const trackedRepairOrDamaged = assets.filter(
      (a) => a.status === 'Repair' || a.status === 'Damaged'
    ).length;

    const staffMaintenanceOpen = maintenance.filter(
      (m) =>
        m.status === 'Repair' ||
        m.status === 'Damaged' ||
        m.status === 'In Progress'
    ).length;

    const trackedValue = assets.reduce((sum, a) => sum + (Number(a.cost) || 0), 0);
    const purchasesValue = purchases.reduce(
      (sum, p) => sum + (Number(p.quantity) || 0) * (Number(p.unitCost) || 0),
      0
    );
    const masterInventoryValue = masterAssets.reduce(
      (sum, item) => sum + getAssetTotalAmount(item),
      0
    );
    const totalValue = masterInventoryValue + trackedValue + purchasesValue;

    const totalMasterUnits = masterAssets.reduce(
      (sum, item) => sum + getAssetTotal(item),
      0
    );
    const masterStockUnits = masterAssets.reduce(
      (sum, item) => sum + (Number(item.stock) || 0),
      0
    );
    const totalStaffAllotted = staffEmployees.reduce(
      (sum, emp) => sum + getEmployeeAllottedCount(emp),
      0
    );

    // Avoid double-counting tracked assets that also have an open tracked-asset maintenance log
    const openTrackedMaintIds = new Set(
      maintenance
        .filter(
          (m) =>
            m.source === 'tracked-asset' &&
            m.assetId &&
            m.status !== 'Completed'
        )
        .map((m) => m.assetId)
    );
    const nonDuplicateTrackedRepair = assets.filter(
      (a) =>
        (a.status === 'Repair' || a.status === 'Damaged') &&
        !openTrackedMaintIds.has(a.id)
    ).length;
    const repairAndDamaged = nonDuplicateTrackedRepair + staffMaintenanceOpen;

    return {
      trackedTotal,
      trackedAssigned,
      trackedAvailable,
      totalMasterUnits,
      masterStockUnits,
      masterInventoryValue,
      repairAndDamaged,
      staffMaintenanceOpen,
      totalValue,
      trackedValue,
      purchasesValue,
      employeeCount: staffEmployees.length,
      totalStaffAllotted,
    };
  }, [assets, masterAssets, staffEmployees, maintenance, purchases]);

  const pendingNotes = useMemo(
    () => getPendingAndDamageNotes(employees),
    [employees]
  );

  const officeSummaries = useMemo(() => {
    return LOCATION_COLUMNS.map((loc) => {
      let units = 0;
      let itemTypes = 0;
      for (const item of masterAssets) {
        const count = Number(item[loc.key]) || 0;
        if (count > 0) {
          itemTypes += 1;
          units += count;
        }
      }
      return { ...loc, units, itemTypes };
    });
  }, [masterAssets]);

  const topMasterAssets = useMemo(() => {
    return [...masterAssets]
      .sort((a, b) => getAssetTotal(b) - getAssetTotal(a))
      .slice(0, 6);
  }, [masterAssets]);

  const allottedBreakdown = useMemo(() => {
    const categoryRows = ALLOTMENT_CATEGORIES.map((cat) => {
      let units = 0;
      const holders = [];
      for (const emp of staffEmployees) {
        const item = emp?.assets?.[cat.key];
        if (item && item.model) {
          const qty = Math.max(1, Number(item.qty) || 1);
          units += qty;
          holders.push({
            emp,
            qty,
            model: toUpperClean(item.model),
            code: toUpperClean(item.code),
            inUse: item.inUse !== false,
          });
        }
      }
      holders.sort(
        (a, b) =>
          b.qty - a.qty ||
          toUpperClean(a.emp.name).localeCompare(toUpperClean(b.emp.name))
      );
      return {
        key: cat.key,
        label: toUpperClean(cat.label),
        units,
        staffCount: holders.length,
        holders,
      };
    }).filter((row) => row.units > 0);

    let additionalUnits = 0;
    const additionalHolders = [];
    let customUnits = 0;
    const customHolders = [];

    for (const emp of staffEmployees) {
      const addList = (emp?.assets?.additional || []).filter(Boolean);
      if (addList.length > 0) {
        additionalUnits += addList.length;
        additionalHolders.push({
          emp,
          qty: addList.length,
          model: addList.map((entry) => toUpperClean(entry)).join(' · '),
          code: '',
          inUse: true,
        });
      }
      const cusList = (emp?.assets?.custom || []).filter((c) => c && c.model);
      if (cusList.length > 0) {
        let empCustomQty = 0;
        const labels = [];
        for (const c of cusList) {
          const q = Math.max(1, Number(c.qty) || 1);
          empCustomQty += q;
          labels.push(`${toUpperClean(c.category)}: ${toUpperClean(c.model)}`);
        }
        customUnits += empCustomQty;
        customHolders.push({
          emp,
          qty: empCustomQty,
          model: labels.join(' · '),
          code: '',
          inUse: cusList.some((c) => c.inUse !== false),
        });
      }
    }

    if (additionalUnits > 0) {
      additionalHolders.sort(
        (a, b) =>
          b.qty - a.qty ||
          toUpperClean(a.emp.name).localeCompare(toUpperClean(b.emp.name))
      );
      categoryRows.push({
        key: 'additional',
        label: 'ADDITIONAL GEAR',
        units: additionalUnits,
        staffCount: additionalHolders.length,
        holders: additionalHolders,
      });
    }
    if (customUnits > 0) {
      customHolders.sort(
        (a, b) =>
          b.qty - a.qty ||
          toUpperClean(a.emp.name).localeCompare(toUpperClean(b.emp.name))
      );
      categoryRows.push({
        key: 'custom',
        label: 'OTHER / CUSTOM ITEMS',
        units: customUnits,
        staffCount: customHolders.length,
        holders: customHolders,
      });
    }

    categoryRows.sort((a, b) => b.units - a.units);

    const staffHolding = staffEmployees
      .map((emp) => ({
        emp,
        count: getEmployeeAllottedCount(emp),
      }))
      .filter((entry) => entry.count > 0)
      .sort((a, b) => b.count - a.count);

    return {
      categoryRows,
      staffHolding,
    };
  }, [staffEmployees]);

  const selectedCategory = useMemo(() => {
    if (!selectedCategoryKey) return null;
    return (
      allottedBreakdown.categoryRows.find(
        (cat) => cat.key === selectedCategoryKey
      ) || null
    );
  }, [allottedBreakdown.categoryRows, selectedCategoryKey]);

  const quickActions = [
    {
      title: 'Add an asset',
      description: 'Register new laptops, phones, or accessories',
      icon: PlusCircle,
      onClick: onOpenAddAsset,
    },
    {
      title: 'Add an employee',
      description: 'Onboard a team member to assign equipment',
      icon: UserPlus,
      onClick: onOpenAddEmployee,
    },
    {
      title: 'Assign or return',
      description: 'Log asset handovers and stock returns instantly',
      icon: ArrowLeftRight,
      onClick: () => onNavigate('handover'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <KpiCard
          label="Total Inventory Units"
          value={stats.totalMasterUnits.toLocaleString('en-IN')}
          subtext={
            stats.masterInventoryValue > 0
              ? `Master Value ${formatINR(stats.masterInventoryValue)}${
                  stats.purchasesValue > 0
                    ? ` · Purchases ${formatINR(stats.purchasesValue)}`
                    : ''
                }`
              : stats.purchasesValue > 0
              ? `${masterAssets.length} item types · Purchases ${formatINR(
                  stats.purchasesValue
                )}`
              : `Across ${masterAssets.length} master item types`
          }
          icon={Package}
          tone="slate"
          onClick={() => onSelectOffice('All')}
          actionHint="All assets"
        />
        <KpiCard
          label="Allotted to Staff"
          value={stats.totalStaffAllotted.toLocaleString('en-IN')}
          subtext="Across employee register"
          icon={UserCheck}
          tone="orange"
          onClick={() => setAllottedModalOpen(true)}
          actionHint="Breakdown"
        />
        <KpiCard
          label="Available in Stock"
          value={stats.masterStockUnits.toLocaleString('en-IN')}
          subtext="Ready in store stock"
          icon={CheckCircle2}
          tone="emerald"
          onClick={() => onSelectOffice('stock')}
          actionHint="View stock"
        />
        <KpiCard
          label="Repair / Damaged"
          value={stats.repairAndDamaged}
          subtext={
            stats.staffMaintenanceOpen > 0
              ? `${stats.staffMaintenanceOpen} open maintenance logs`
              : 'No open repair logs'
          }
          icon={Wrench}
          tone="amber"
          onClick={() => onNavigate('maintenance')}
          actionHint="View log"
        />
        <KpiCard
          label="Employees"
          value={stats.employeeCount}
          subtext={`${stats.totalStaffAllotted} allotted staff items`}
          icon={Users}
          tone="blue"
          onClick={() =>
            onOpenEmployees ? onOpenEmployees('all') : onNavigate('employees')
          }
          actionHint="View all"
        />
      </div>

      {/* Office-wise Master Inventory Summary (Clickable) */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Master Inventory by Office
              </h2>
              <p className="text-xs text-slate-500">
                Click any office to view its filtered inventory ({masterAssets.length} item types •{' '}
                <span className="font-semibold text-slate-700 tabular-nums">
                  {stats.totalMasterUnits.toLocaleString('en-IN')}
                </span>{' '}
                total units)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectOffice('All')}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#FF6B00] hover:text-[#EA580C] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <span>Open master sheet</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {officeSummaries.map((office) => (
            <button
              key={office.key}
              type="button"
              onClick={() => onSelectOffice(office.key)}
              className="group text-left p-3.5 rounded-xl bg-[#FAFAFA] hover:bg-[#FFF7ED] border border-[#E5E7EB] hover:border-[#FED7AA] transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-slate-700 group-hover:text-[#EA580C] truncate transition-colors">
                  {office.label}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#FF6B00] shrink-0 transition-colors" />
              </div>
              <p className="mt-2 text-xl font-extrabold text-slate-900 group-hover:text-[#C2410C] tracking-tight tabular-nums leading-none transition-colors">
                {office.units.toLocaleString('en-IN')}
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-slate-500 tabular-nums">
                {office.itemTypes} {office.itemTypes === 1 ? 'item type' : 'item types'}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Main Content Split: Recent Tracked Assets + Quick Actions & Pending Notes */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Top Master Inventory Overview Table */}
        <section className="xl:col-span-2 bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Top Master Inventory Items
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Highest-quantity equipment across all offices and store stock
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('assets')}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#FF6B00] hover:text-[#EA580C] transition-colors cursor-pointer shrink-0"
            >
              <span>View all</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Asset</th>
                  <th className="py-3 px-3 text-center">A Office</th>
                  <th className="py-3 px-3 text-center">B Office</th>
                  <th className="py-3 px-3 text-center">C Office</th>
                  <th className="py-3 px-3 text-center">Stock</th>
                  <th className="py-3 px-5 text-right">Total Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {topMasterAssets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 px-5 text-center text-sm text-slate-500"
                    >
                      No master assets registered yet. Click &ldquo;+ Add New Asset&rdquo; to get started.
                    </td>
                  </tr>
                ) : (
                  topMasterAssets.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                            {item.id}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {toUpperClean(item.name)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center tabular-nums text-slate-700 font-medium">
                        {item.aBlock || <span className="text-slate-300">0</span>}
                      </td>
                      <td className="py-3.5 px-3 text-center tabular-nums text-slate-700 font-medium">
                        {item.bBlock || <span className="text-slate-300">0</span>}
                      </td>
                      <td className="py-3.5 px-3 text-center tabular-nums text-slate-700 font-medium">
                        {item.cBlock || <span className="text-slate-300">0</span>}
                      </td>
                      <td className="py-3.5 px-3 text-center tabular-nums text-slate-700 font-medium">
                        {item.stock || <span className="text-slate-300">0</span>}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center justify-center min-w-[38px] px-2.5 py-1 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] text-xs font-extrabold tabular-nums">
                          {getAssetTotal(item).toLocaleString('en-IN')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Column: Quick Actions + Pending / Damage Notes */}
        <div className="space-y-6">
          <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
            <div className="mb-4">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Quick actions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Common workflows at a glance
              </p>
            </div>

            <div className="space-y-2.5">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.title}
                    type="button"
                    onClick={action.onClick}
                    className="w-full flex items-center gap-3.5 p-3.5 rounded-xl border border-[#E5E7EB] hover:border-[#FF6B00]/50 hover:bg-[#FFF7ED]/60 text-left transition-all group cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5] group-hover:bg-[#FF6B00] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 group-hover:text-[#EA580C] transition-colors">
                        {action.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {action.description}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#FF6B00] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Pending / Damage Notes Highlight */}
          {pendingNotes.length > 0 && (
            <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-100 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                    Pending / Damage Notes
                  </h2>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums">
                  {pendingNotes.length}
                </span>
              </div>

              <div className="space-y-2">
                {pendingNotes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() =>
                      note.type === 'stock'
                        ? onSelectOffice('stock')
                        : onInspectEmployee(note.employeeId)
                    }
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                      note.type === 'damage'
                        ? 'bg-rose-50/60 hover:bg-rose-50 border-rose-200/80'
                        : 'bg-sky-50/60 hover:bg-sky-50 border-sky-200/80'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {note.type === 'damage' ? (
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      ) : (
                        <Archive className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {toUpperClean(note.employeeName)}{' '}
                          <span className="font-mono font-medium text-slate-500">
                            ({note.employeeId})
                          </span>
                        </p>
                        <p
                          className={`text-xs mt-0.5 font-medium ${
                            note.type === 'damage'
                              ? 'text-rose-700'
                              : 'text-sky-700'
                          }`}
                        >
                          {toUpperClean(note.detail)}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Allotted to Staff Breakdown Modal */}
      <Modal
        isOpen={allottedModalOpen}
        onClose={handleCloseAllottedModal}
        title={
          selectedCategory
            ? `${selectedCategory.label} — ALLOTMENT DETAILS`
            : 'ALLOTTED TO STAFF — CATEGORY BREAKDOWN'
        }
        subtitle={
          selectedCategory
            ? `${selectedCategory.units.toLocaleString('en-IN')} ${
                selectedCategory.units === 1 ? 'UNIT' : 'UNITS'
              } ALLOTTED TO ${selectedCategory.staffCount} ${
                selectedCategory.staffCount === 1 ? 'EMPLOYEE' : 'EMPLOYEES'
              }`
            : `${stats.totalStaffAllotted.toLocaleString('en-IN')} ALLOTTED UNITS ACROSS ${allottedBreakdown.staffHolding.length} OF ${staffEmployees.length} ${
                staffEmployees.length === 1 ? 'EMPLOYEE' : 'EMPLOYEES'
              }`
        }
        maxWidth="max-w-3xl"
      >
        <div className="space-y-5">
          {selectedCategory ? (
            <>
              {/* Category Drill-Down Header & Back Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FFF7ED] border border-[#FED7AA]">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryKey(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-orange-50 text-slate-800 hover:text-[#EA580C] border border-[#FED7AA] text-xs font-bold tracking-wide transition-colors cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>ALL CATEGORIES</span>
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#9A3412] truncate">
                      {selectedCategory.label}
                    </p>
                    <p className="text-[11px] font-semibold text-[#C2410C] tabular-nums">
                      {selectedCategory.staffCount}{' '}
                      {selectedCategory.staffCount === 1
                        ? 'EMPLOYEE'
                        : 'EMPLOYEES'}{' '}
                      HOLDING THIS CATEGORY
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                  <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-[#FF6B00] text-white text-xs font-extrabold tabular-nums shadow-sm">
                    {selectedCategory.units.toLocaleString('en-IN')}{' '}
                    {selectedCategory.units === 1 ? 'UNIT' : 'UNITS'}
                  </span>
                </div>
              </div>

              {/* Employees Holding Selected Category */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    EMPLOYEES HOLDING {selectedCategory.label} (CLICK TO INSPECT)
                  </p>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    {selectedCategory.holders.length}{' '}
                    {selectedCategory.holders.length === 1
                      ? 'EMPLOYEE'
                      : 'EMPLOYEES'}
                  </span>
                </div>

                <div className="max-h-80 overflow-y-auto border border-[#E5E7EB] rounded-xl divide-y divide-slate-100">
                  {selectedCategory.holders.map((holder) => {
                    const { emp, qty, model, code, inUse } = holder;
                    const { displayName, tag } = splitEmployeeNameAndTag(
                      emp.name
                    );
                    const hasDamage = /damage/i.test(model || '');
                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => {
                          handleCloseAllottedModal();
                          onInspectEmployee(emp.id);
                        }}
                        className="w-full px-3.5 py-3 hover:bg-[#FFF7ED]/70 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                            {getInitials(displayName)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {toUpperClean(displayName)}
                              </span>
                              {tag && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase shrink-0">
                                  {toUpperClean(tag)}
                                </span>
                              )}
                              {!inUse && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold uppercase shrink-0">
                                  NOT IN USE
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                              {toUpperClean(emp.id)}
                              {emp.phone ? ` · ${emp.phone}` : ''}
                            </p>
                            {model && (
                              <p
                                className={`text-xs font-semibold mt-1 truncate ${
                                  hasDamage
                                    ? 'text-rose-600'
                                    : 'text-slate-700'
                                }`}
                              >
                                {model}
                                {code ? ` · CODE: ${code}` : ''}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="inline-flex items-center justify-center min-w-[38px] h-7 px-2.5 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] text-xs font-extrabold tabular-nums">
                            {qty > 1 ? `×${qty}` : `${qty} UNIT`}
                          </span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Category Breakdown Grid (Clickable) */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    ITEMS BY CATEGORY (CLICK TO DRILL DOWN)
                  </p>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {allottedBreakdown.categoryRows.length}{' '}
                    {allottedBreakdown.categoryRows.length === 1
                      ? 'CATEGORY'
                      : 'CATEGORIES'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {allottedBreakdown.categoryRows.map((cat) => (
                    <div
                      key={cat.key}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedCategoryKey(cat.key)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedCategoryKey(cat.key);
                        }
                      }}
                      aria-label={`INSPECT ${cat.label}: ${cat.units} UNITS ACROSS ${cat.staffCount} EMPLOYEES`}
                      className="group p-3 rounded-xl bg-[#FAFAFA] hover:bg-[#FFF7ED]/70 border border-[#E5E7EB] hover:border-[#FF6B00]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]/40 focus-visible:border-[#FF6B00] flex items-center justify-between gap-2 cursor-pointer transition-all"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#EA580C] truncate transition-colors">
                            {toUpperClean(cat.label)}
                          </p>
                          <ArrowUpRight className="w-3 h-3 text-[#FF6B00] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 shrink-0 transition-opacity" />
                        </div>
                        <p className="text-[11px] font-medium text-slate-500 tabular-nums mt-0.5">
                          {cat.staffCount}{' '}
                          {cat.staffCount === 1 ? 'EMPLOYEE' : 'EMPLOYEES'}
                        </p>
                      </div>
                      <span className="inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-full bg-[#FFF7ED] group-hover:bg-[#FF6B00] text-[#EA580C] group-hover:text-white border border-[#FED7AA] group-hover:border-[#FF6B00] text-xs font-extrabold tabular-nums shrink-0 transition-colors">
                        {cat.units}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Click-to-Inspect Employee List */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    STAFF HOLDING EQUIPMENT (CLICK TO INSPECT)
                  </p>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    {allottedBreakdown.staffHolding.length} STAFF
                  </span>
                </div>
                <div className="max-h-64 overflow-y-auto border border-[#E5E7EB] rounded-xl divide-y divide-slate-100">
                  {allottedBreakdown.staffHolding.map(({ emp, count }) => {
                    const { displayName, tag } = splitEmployeeNameAndTag(
                      emp.name
                    );
                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => {
                          handleCloseAllottedModal();
                          onInspectEmployee(emp.id);
                        }}
                        className="w-full px-3.5 py-2.5 hover:bg-[#FFF7ED]/70 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] flex items-center justify-center text-xs font-bold shrink-0">
                            {getInitials(displayName)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {toUpperClean(displayName)}
                              </span>
                              {tag && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase shrink-0">
                                  {toUpperClean(tag)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-slate-500">
                              {toUpperClean(emp.id)}
                              {emp.phone ? ` · ${emp.phone}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {emp.status !== 'Active' && (
                            <StatusBadge status={emp.status} showDot={false} />
                          )}
                          <span className="inline-flex items-center justify-center min-w-[32px] h-6 px-2 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] text-xs font-bold tabular-nums">
                            {count} {count === 1 ? 'ITEM' : 'ITEMS'}
                          </span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Footer Actions */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCloseAllottedModal}
              className="px-4 py-2 text-xs font-bold tracking-wide text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              CLOSE
            </button>
            <button
              type="button"
              onClick={() => {
                const targetFilter =
                  selectedCategoryKey === 'mobile' ||
                  selectedCategoryKey === 'laptop' ||
                  selectedCategoryKey === 'additional'
                    ? selectedCategoryKey
                    : 'allotted';
                handleCloseAllottedModal();
                if (onOpenEmployees) {
                  onOpenEmployees(targetFilter);
                } else {
                  onNavigate('employees');
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold tracking-wide text-white bg-[#FF6B00] hover:bg-[#EA580C] rounded-lg shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
            >
              <span>OPEN IN EMPLOYEES</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
