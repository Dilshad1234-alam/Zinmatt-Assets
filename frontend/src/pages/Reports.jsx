import React, { useMemo } from 'react';
import {
  IndianRupee,
  Users,
  Layers,
  Wrench,
  Building2,
  ArrowUpRight,
  AlertTriangle,
  Archive,
  Info,
} from 'lucide-react';
import KpiCard from '../components/KpiCard';
import StatusBadge from '../components/StatusBadge';
import { ASSET_STATUSES } from '../data/seedData';
import {
  LOCATION_COLUMNS,
  getAssetTotal,
  getAssetTotalAmount,
} from '../data/masterAssetsData';
import {
  getEmployeeAllottedCount,
  getPendingAndDamageNotes,
  isStockPlaceholderRecord,
  splitEmployeeNameAndTag,
} from '../data/employeeAllotmentsData';
import { formatINR, getInitials, toUpperClean } from '../utils/formatters';

const STATUS_BAR_COLORS = {
  Assigned: 'bg-[#FF6B00]',
  Available: 'bg-emerald-500',
  Repair: 'bg-amber-500',
  Damaged: 'bg-rose-500',
};

export default function Reports({
  assets,
  masterAssets = [],
  employees,
  maintenance,
  purchases = [],
  onSelectOffice,
  onInspectEmployee,
}) {
  const staffEmployees = useMemo(
    () => employees.filter((emp) => !isStockPlaceholderRecord(emp)),
    [employees]
  );

  const summary = useMemo(() => {
    const trackedValue = assets.reduce(
      (sum, a) => sum + (Number(a.cost) || 0),
      0
    );
    const purchasesValue = purchases.reduce(
      (sum, p) => sum + (Number(p.quantity) || 0) * (Number(p.unitCost) || 0),
      0
    );
    const masterInventoryValue = masterAssets.reduce(
      (sum, item) => sum + getAssetTotalAmount(item),
      0
    );
    const pricedMasterCount = masterAssets.filter(
      (item) => (Number(item.unitAmount) || 0) > 0
    ).length;
    const totalInventoryValue =
      masterInventoryValue + trackedValue + purchasesValue;
    const uniqueTrackedCategories = new Set(assets.map((a) => a.category)).size;
    return {
      masterInventoryValue,
      pricedMasterCount,
      trackedValue,
      purchasesValue,
      totalInventoryValue,
      employeeCount: staffEmployees.length,
      categoryCount: masterAssets.length || uniqueTrackedCategories,
      maintenanceCount: maintenance.length,
    };
  }, [assets, masterAssets, staffEmployees, maintenance, purchases]);

  const statusBreakdown = useMemo(() => {
    const allottedUnits = staffEmployees.reduce(
      (sum, emp) => sum + getEmployeeAllottedCount(emp),
      0
    );
    const stockUnits = masterAssets.reduce(
      (sum, item) => sum + (Number(item.stock) || 0),
      0
    );
    const repairCount = maintenance.filter(
      (m) => m.status === 'Repair' || m.status === 'In Progress'
    ).length;
    const damagedCount = maintenance.filter(
      (m) => m.status === 'Damaged'
    ).length;

    const counts = {
      Assigned: allottedUnits,
      Available: stockUnits,
      Repair: repairCount,
      Damaged: damagedCount,
    };

    const totalItems = allottedUnits + stockUnits + repairCount + damagedCount;
    const divisor = totalItems || 1;

    return {
      totalItems,
      rows: ASSET_STATUSES.map((status) => {
        const count = counts[status] || 0;
        const pct = totalItems > 0 ? Math.round((count / divisor) * 100) : 0;
        return { status, count, pct };
      }),
    };
  }, [staffEmployees, masterAssets, maintenance]);

  const employeeBreakdown = useMemo(() => {
    return staffEmployees.map((emp) => {
      const trackedAssigned = assets.filter((a) => a.assignedTo === emp.name);
      const allottedCount = getEmployeeAllottedCount(emp);
      return {
        ...emp,
        assetCount: allottedCount + trackedAssigned.length,
      };
    });
  }, [staffEmployees, assets]);

  const pendingNotes = useMemo(
    () => getPendingAndDamageNotes(employees),
    [employees]
  );

  const officeBreakdown = useMemo(() => {
    const rows = LOCATION_COLUMNS.map((loc) => {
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
    const totalUnits = masterAssets.reduce(
      (sum, item) => sum + getAssetTotal(item),
      0
    );
    const divisor = totalUnits || 1;
    return {
      totalUnits,
      rows: rows.map((r) => ({
        ...r,
        pct: Math.round((r.units / divisor) * 100),
      })),
    };
  }, [masterAssets]);

  return (
    <div className="space-y-6">
      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Inventory Value"
          value={formatINR(summary.totalInventoryValue)}
          subtext={`Master ${formatINR(summary.masterInventoryValue)}${
            summary.trackedValue > 0
              ? ` + Tracked ${formatINR(summary.trackedValue)}`
              : ''
          } + Purchases ${formatINR(summary.purchasesValue)}`}
          icon={IndianRupee}
          tone="orange"
        />
        <KpiCard
          label="Employees"
          value={summary.employeeCount}
          subtext="Staff in allotment register"
          icon={Users}
          tone="slate"
        />
        <KpiCard
          label="Master Item Types"
          value={summary.categoryCount}
          subtext={`${officeBreakdown.totalUnits.toLocaleString('en-IN')} total office units`}
          icon={Layers}
          tone="emerald"
        />
        <KpiCard
          label="Maintenance Records"
          value={summary.maintenanceCount}
          subtext="Logged service & damage entries"
          icon={Wrench}
          tone="amber"
        />
      </div>

      {/* Pricing Coverage Note */}
      {summary.pricedMasterCount < masterAssets.length && (
        <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-[#E5E7EB] flex items-center gap-2.5 text-xs text-slate-600">
          <Info className="w-4 h-4 text-[#FF6B00] shrink-0" />
          <span>
            {summary.pricedMasterCount === 0 ? (
              <>
                <strong>Master Inventory Valuation:</strong> Edit any item in{' '}
                <strong>All Assets</strong> to set its{' '}
                <strong>Unit Amount (₹)</strong> and auto-calculate live inventory value.
              </>
            ) : (
              <>
                <strong>Pricing Coverage:</strong>{' '}
                <strong>
                  {summary.pricedMasterCount} of {masterAssets.length}
                </strong>{' '}
                Master Inventory items have a Unit Amount set (Master Value:{' '}
                <strong className="text-slate-900 tabular-nums">
                  {formatINR(summary.masterInventoryValue)}
                </strong>
                ).
              </>
            )}
          </span>
        </div>
      )}

      {/* Pending / Damage Notes Highlight */}
      {pendingNotes.length > 0 && (
        <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
          <div className="flex items-center justify-between gap-3 mb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 tracking-tight">
                  Pending / Damage Notes
                </h2>
                <p className="text-xs text-slate-500">
                  Flagged damaged gear and reserve stock pools requiring attention
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold tabular-nums">
              {pendingNotes.length}{' '}
              {pendingNotes.length === 1 ? 'highlight' : 'highlights'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() =>
                  note.type === 'stock'
                    ? onSelectOffice('stock')
                    : onInspectEmployee(note.employeeId)
                }
                className={`group text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  note.type === 'damage'
                    ? 'bg-rose-50/50 hover:bg-rose-50 border-rose-200'
                    : 'bg-sky-50/50 hover:bg-sky-50 border-sky-200'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      note.type === 'damage'
                        ? 'bg-rose-100 text-rose-600'
                        : 'bg-sky-100 text-sky-600'
                    }`}
                  >
                    {note.type === 'damage' ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <Archive className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {toUpperClean(note.employeeName)}{' '}
                      <span className="font-mono text-xs font-medium text-slate-500">
                        ({note.employeeId})
                      </span>
                    </p>
                    <p
                      className={`text-xs font-semibold mt-0.5 truncate ${
                        note.type === 'damage'
                          ? 'text-rose-700'
                          : 'text-sky-700'
                      }`}
                    >
                      {toUpperClean(note.detail)}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 group-hover:text-[#EA580C] shrink-0">
                  <span>Inspect</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Two-Column Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Assets by Status */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
          <div className="pb-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Assets by status
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Allotted staff items, store stock, and open repair/damage logs
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {statusBreakdown.totalItems.toLocaleString('en-IN')} total
            </span>
          </div>

          <div className="mt-4 space-y-4">
            {statusBreakdown.rows.map((item) => (
              <div key={item.status} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <StatusBadge status={item.status} />
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-sm font-bold text-slate-900">
                      {item.count.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-slate-400 w-9 text-right">
                      {item.pct}%
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      STATUS_BAR_COLORS[item.status] || 'bg-slate-400'
                    }`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Assets by Employee */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
          <div className="pb-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Assets by employee
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Allotted item count per staff member — click to inspect
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {staffEmployees.length} employees
            </span>
          </div>

          <div className="mt-2 max-h-[320px] overflow-y-auto divide-y divide-slate-100 pr-1">
            {employeeBreakdown.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No employees available.
              </p>
            ) : (
              employeeBreakdown.map((emp) => {
                const { displayName, tag } = splitEmployeeNameAndTag(emp.name);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => onInspectEmployee(emp.id)}
                    className="w-full text-left py-2.5 px-2 -mx-2 rounded-lg hover:bg-[#FFF7ED]/60 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] flex items-center justify-center text-xs font-bold shrink-0">
                        {getInitials(displayName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {toUpperClean(displayName)}
                          </p>
                          {tag && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase shrink-0">
                              {toUpperClean(tag)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {emp.id}
                          {emp.phone ? ` · ${emp.phone}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {emp.status !== 'Active' && (
                        <StatusBadge status={emp.status} showDot={false} />
                      )}
                      <span
                        className={`inline-flex items-center justify-center min-w-[32px] h-7 px-2.5 rounded-full text-xs font-bold ${
                          emp.assetCount > 0
                            ? 'bg-[#FFF7ED] text-[#EA580C] ring-1 ring-[#FED7AA]'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {emp.assetCount}{' '}
                        {emp.assetCount === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Assets by Office / Location (Clickable) */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
        <div className="pb-4 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Assets by office
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Master inventory unit distribution across offices — click any office to inspect its items
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {officeBreakdown.totalUnits.toLocaleString('en-IN')} office units
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {officeBreakdown.rows.map((office) => (
            <button
              key={office.key}
              type="button"
              onClick={() => onSelectOffice(office.key)}
              className="group text-left p-4 rounded-xl bg-[#FAFAFA] hover:bg-[#FFF7ED] border border-[#E5E7EB] hover:border-[#FED7AA] transition-all cursor-pointer space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 group-hover:text-[#EA580C] transition-colors">
                  {office.label}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] opacity-80 group-hover:opacity-100">
                  <span>View</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <div>
                  <span className="text-2xl font-extrabold text-slate-900 group-hover:text-[#C2410C] tracking-tight transition-colors">
                    {office.units.toLocaleString('en-IN')}
                  </span>
                  <span className="ml-1.5 text-xs font-medium text-slate-500">
                    {office.units === 1 ? 'unit' : 'units'}
                  </span>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {office.itemTypes}{' '}
                  {office.itemTypes === 1 ? 'item type' : 'item types'} ·{' '}
                  {office.pct}%
                </span>
              </div>

              <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FF6B00] transition-all duration-300"
                  style={{ width: `${office.pct}%` }}
                />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
