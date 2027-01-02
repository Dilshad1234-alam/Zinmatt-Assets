import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  PackagePlus,
  Phone,
  Plus,
  Check,
  X,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Copy,
  Layers,
  ShoppingCart,
} from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { getTodayISO } from '../data/seedData';
import {
  ALLOTMENT_CATEGORIES,
  hasEmployeeDamageFlag,
  normalizeEmployee,
  splitEmployeeNameAndTag,
} from '../data/employeeAllotmentsData';
import { formatDisplayDate, getInitials, toUpperClean } from '../utils/formatters';

function matchStandardCategory(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!cleaned) return null;

  for (const cat of ALLOTMENT_CATEGORIES) {
    if (
      cleaned === cat.label.toLowerCase() ||
      cleaned === cat.shortLabel.toLowerCase() ||
      cleaned === cat.key.toLowerCase()
    ) {
      return cat;
    }
  }
  if (
    cleaned === 'phone' ||
    cleaned === 'mobile phone' ||
    cleaned === 'smartphone'
  ) {
    return ALLOTMENT_CATEGORIES.find((c) => c.key === 'mobile');
  }
  if (
    cleaned === 'computer' ||
    cleaned === 'pc' ||
    cleaned === 'desktop' ||
    cleaned === 'notebook'
  ) {
    return ALLOTMENT_CATEGORIES.find((c) => c.key === 'laptop');
  }
  if (
    cleaned === 'headphone' ||
    cleaned === 'earphones' ||
    cleaned === 'headphones' ||
    cleaned === 'earphone & headphone' ||
    cleaned === 'earphone & hadephone'
  ) {
    return ALLOTMENT_CATEGORIES.find((c) => c.key === 'earphone');
  }
  return null;
}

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

export default function EmployeeAssetsModal({
  employee,
  individualAssets = [],
  assignedUnits = [],
  masterAssets = [],
  allAssetUnits = [],
  onClose,
  onUpdateEmployee,
  onAssignUnit,
  onReturnAllottedItem,
  onMarkItemDamaged,
  onGoToPurchases,
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [addAssetId, setAddAssetId] = useState('');
  const [addUnitId, setAddUnitId] = useState('');
  const [addModel, setAddModel] = useState('');
  const [addQty, setAddQty] = useState('1');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState('');

  // Action confirmation panel state: { type: 'return' | 'damage', target }
  const [pendingAction, setPendingAction] = useState(null);
  const [actionQty, setActionQty] = useState('1');
  const [actionDate, setActionDate] = useState(() => getTodayISO());
  const [actionNotes, setActionNotes] = useState('');
  const [damageIssue, setDamageIssue] = useState('');
  const [damageStatus, setDamageStatus] = useState('Damaged');
  const [damageCost, setDamageCost] = useState('0');

  const [feedbackBanner, setFeedbackBanner] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    setShowAddForm(false);
    setPendingAction(null);
    setAddError('');
    setFeedbackBanner(null);
    setCopiedSummary(false);
  }, [employee?.id]);

  const normalized = useMemo(
    () => (employee ? normalizeEmployee(employee) : null),
    [employee]
  );

  // Available unique units grouped by MA-XX (sorted U01..UN) for the inline + ADD ITEM unit-lock form
  const availableUnitsByAsset = useMemo(() => {
    const map = new Map();
    for (const u of allAssetUnits) {
      if (toUpperClean(u.status) === 'AVAILABLE' && !u.assignedToEmployeeId) {
        const code = toUpperClean(u.assetId);
        if (!map.has(code)) map.set(code, []);
        map.get(code).push(u);
      }
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) => getUnitSeqNumber(a.unitId) - getUnitSeqNumber(b.unitId)
      );
    }
    return map;
  }, [allAssetUnits]);

  const availableMasterAssets = useMemo(() => {
    return masterAssets.filter((m) => {
      const code = toUpperClean(m.assetId || m.id);
      return (availableUnitsByAsset.get(code) || []).length > 0;
    });
  }, [masterAssets, availableUnitsByAsset]);

  const selectedAddAsset = useMemo(() => {
    if (!addAssetId) return null;
    return (
      masterAssets.find(
        (m) => toUpperClean(m.assetId || m.id) === toUpperClean(addAssetId)
      ) || null
    );
  }, [masterAssets, addAssetId]);

  const availableUnitsForAddAsset = useMemo(() => {
    if (!addAssetId) return [];
    return availableUnitsByAsset.get(toUpperClean(addAssetId)) || [];
  }, [availableUnitsByAsset, addAssetId]);

  const addAvailableCount = availableUnitsForAddAsset.length;
  const parsedAddQty = parseInt(addQty, 10) || 1;
  const addExceedsAvailable =
    Boolean(selectedAddAsset) &&
    !addUnitId &&
    addAvailableCount > 0 &&
    parsedAddQty > addAvailableCount;

  // Single deduplicated unified list combining locked AssetUnits + any uncovered allotments/additional gear
  const unifiedItems = useMemo(() => {
    if (!normalized) return [];
    const rows = [];
    const coveredByCategory = new Map();
    const coveredUnitIds = new Set();

    // 1. Authoritative unique tracked AssetUnits held by this employee
    for (const u of assignedUnits) {
      if (!u || toUpperClean(u.status) === 'AVAILABLE') continue;
      const unitId = toUpperClean(u.unitId);
      const assetName = toUpperClean(u.assetName);
      const modelDetail = toUpperClean(u.modelDetail);
      const rawStatus = toUpperClean(u.status || 'ASSIGNED');
      const status =
        rawStatus === 'DAMAGED' ||
        rawStatus === 'REPAIR' ||
        /damage/i.test(modelDetail)
          ? rawStatus === 'REPAIR'
            ? 'REPAIR'
            : 'DAMAGED'
          : 'ASSIGNED';

      coveredUnitIds.add(unitId);
      const catKey = mapUnitNameToCategoryKey(assetName);
      if (catKey) {
        coveredByCategory.set(catKey, (coveredByCategory.get(catKey) || 0) + 1);
      }

      rows.push({
        rowKey: `unit:${unitId}`,
        kind: 'unit',
        badge: unitId,
        unitId,
        assetId: toUpperClean(u.assetId),
        categoryKey: catKey || '',
        categoryLabel: assetName,
        title: assetName,
        subtitle:
          modelDetail && modelDetail !== assetName ? modelDetail : '',
        date: u.assignedDate || '',
        qty: 1,
        status,
      });
    }

    // 2. Uncovered standard categories (only if employee has more items than tracked AssetUnits)
    for (const cat of ALLOTMENT_CATEGORIES) {
      const item = normalized.assets[cat.key];
      if (!item || !item.model) continue;
      const totalQty = Math.max(1, Number(item.qty) || 1);
      const covered = coveredByCategory.get(cat.key) || 0;
      const uncoveredQty = totalQty - covered;
      if (uncoveredQty <= 0) continue;

      const isItemDamaged = /damage/i.test(item.model);
      rows.push({
        rowKey: `standard:${cat.key}`,
        kind: 'standard',
        badge: toUpperClean(item.code || cat.shortLabel),
        unitId: '',
        assetId: '',
        categoryKey: cat.key,
        categoryLabel: toUpperClean(cat.label),
        title: toUpperClean(cat.label),
        subtitle: toUpperClean(item.model),
        date: '',
        qty: uncoveredQty,
        status: isItemDamaged ? 'DAMAGED' : 'ASSIGNED',
      });
    }

    // 3. Uncovered custom items (skip ones already represented by a locked unitId)
    for (const item of normalized.assets.custom || []) {
      if (!item || !item.model) continue;
      if (
        coveredUnitIds.has(toUpperClean(item.id)) ||
        coveredUnitIds.has(toUpperClean(item.code))
      ) {
        continue;
      }
      const isItemDamaged =
        /damage/i.test(item.model) || /damage/i.test(item.category);
      rows.push({
        rowKey: `custom:${item.id}`,
        kind: 'custom',
        badge: toUpperClean(item.code || item.id),
        unitId: '',
        assetId: '',
        customId: item.id,
        categoryKey: '',
        categoryLabel: toUpperClean(item.category),
        title: toUpperClean(item.category),
        subtitle: toUpperClean(item.model),
        date: '',
        qty: Math.max(1, Number(item.qty) || 1),
        status: isItemDamaged ? 'DAMAGED' : 'ASSIGNED',
      });
    }

    // 4. Additional gear entries (e.g. LAPTOP STAND, RING LIGHT, ALMIRA, UPS)
    (normalized.assets.additional || []).forEach((extra, idx) => {
      if (!extra) return;
      const cleanExtra = toUpperClean(extra);
      rows.push({
        rowKey: `additional:${idx}`,
        kind: 'additional',
        badge: 'EXTRA',
        unitId: '',
        assetId: '',
        additionalIdx: idx,
        categoryKey: '',
        categoryLabel: 'ADDITIONAL GEAR',
        title: 'ADDITIONAL GEAR',
        subtitle: cleanExtra,
        date: '',
        qty: 1,
        status: /damage/i.test(cleanExtra) ? 'DAMAGED' : 'ASSIGNED',
      });
    });

    // 5. Any legacy trackedAssets assigned to this employee
    for (const asset of individualAssets) {
      if (!asset) continue;
      const code = toUpperClean(asset.id);
      if (coveredUnitIds.has(code)) continue;
      const st = toUpperClean(asset.status || 'ASSIGNED');
      rows.push({
        rowKey: `tracked:${code}`,
        kind: 'tracked',
        badge: code,
        unitId: '',
        assetId: code,
        categoryKey: '',
        categoryLabel: toUpperClean(asset.category || 'ASSET'),
        title: toUpperClean(asset.name),
        subtitle: toUpperClean(asset.serialNumber || asset.category || ''),
        date: asset.createdAt || '',
        qty: 1,
        status: st === 'DAMAGED' || st === 'REPAIR' ? st : 'ASSIGNED',
      });
    }

    return rows;
  }, [normalized, assignedUnits, individualAssets]);

  if (!normalized) return null;

  const { displayName, tag } = splitEmployeeNameAndTag(normalized.name);
  const totalAllottedCount = unifiedItems.reduce(
    (sum, row) => sum + (Number(row.qty) || 1),
    0
  );
  const isDamaged =
    hasEmployeeDamageFlag(normalized) ||
    unifiedItems.some((r) => r.status === 'DAMAGED' || r.status === 'REPAIR');

  const commitAssetsUpdate = (nextAssets, explicitStatus) => {
    const candidate = normalizeEmployee({
      ...normalized,
      assets: nextAssets,
      status: explicitStatus ?? normalized.status,
    });
    const stillHasDamage =
      ALLOTMENT_CATEGORIES.some(
        (c) =>
          candidate.assets[c.key] &&
          /damage/i.test(candidate.assets[c.key].model)
      ) ||
      (candidate.assets.custom || []).some(
        (c) => /damage/i.test(c.model) || /damage/i.test(c.category)
      ) ||
      (candidate.assets.additional || []).some((a) => /damage/i.test(a));

    if (stillHasDamage && candidate.status === 'Active') {
      candidate.status = 'Flagged/Damage';
    } else if (!stillHasDamage && candidate.status === 'Flagged/Damage') {
      candidate.status = 'Active';
    }
    onUpdateEmployee(candidate);
  };

  const openReturnPrompt = (row) => {
    setShowAddForm(false);
    setPendingAction({ type: 'return', target: row });
    setActionQty('1');
    setActionDate(getTodayISO());
    setActionNotes('');
  };

  const openDamagePrompt = (row) => {
    setShowAddForm(false);
    setPendingAction({ type: 'damage', target: row });
    setActionDate(getTodayISO());
    setDamageIssue(
      toUpperClean(
        `${row.title} DAMAGED${row.subtitle ? ` — ${row.subtitle}` : ''}`
      )
    );
    setDamageStatus('Damaged');
    setDamageCost('0');
    setActionNotes('');
  };

  const handleConfirmPendingAction = (e) => {
    if (e) e.preventDefault();
    if (!pendingAction) return;
    const { type, target } = pendingAction;

    if (type === 'return') {
      const qtyToReturn = Math.min(
        target.qty || 1,
        Math.max(1, parseInt(actionQty, 10) || 1)
      );
      onReturnAllottedItem?.({
        employeeId: normalized.id,
        employeeName: normalized.name,
        kind: target.kind,
        assetId: target.assetId || '',
        unitIds: target.unitId ? [target.unitId] : [],
        categoryKey: target.categoryKey || '',
        categoryLabel: target.categoryLabel,
        customId: target.customId || '',
        additionalIdx: target.additionalIdx,
        model: target.subtitle || target.title,
        qty: qtyToReturn,
        returnStatus: 'AVAILABLE',
        date: actionDate || getTodayISO(),
        notes: toUpperClean(actionNotes),
      });
      setFeedbackBanner({
        tone: 'emerald',
        text: target.unitId
          ? `RELEASED ${target.unitId} (${target.title}) BACK TO AVAILABLE STOCK.`
          : `RETURNED ${qtyToReturn}× ${target.subtitle || target.title} TO STOCK.`,
      });
      setPendingAction(null);
      return;
    }

    if (type === 'damage') {
      onMarkItemDamaged?.({
        employeeId: normalized.id,
        employeeName: normalized.name,
        kind: target.kind,
        unitId: target.unitId || '',
        categoryKey: target.categoryKey || '',
        categoryLabel: target.categoryLabel,
        customId: target.customId || '',
        additionalIdx: target.additionalIdx,
        model: target.subtitle || target.title,
        date: actionDate || getTodayISO(),
        issue:
          toUpperClean(damageIssue) ||
          toUpperClean(`${target.title} DAMAGED`),
        status: damageStatus,
        cost: Math.max(0, Number(damageCost) || 0),
        removeFromActiveUse: true,
        notes: toUpperClean(actionNotes),
      });
      setFeedbackBanner({
        tone: 'rose',
        text: `FLAGGED ${target.unitId || target.title} AS ${toUpperClean(
          damageStatus
        )} & LOGGED IN REPAIR & MAINTENANCE.`,
      });
      setPendingAction(null);
    }
  };

  const openAddForm = () => {
    setPendingAction(null);
    setAddAssetId('');
    setAddUnitId('');
    setAddModel('');
    setAddQty('1');
    setAddError('');
    setShowAddForm((prev) => !prev);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setAddError('');

    if (!selectedAddAsset) {
      setAddError('Please select an available MA-XX asset from inventory.');
      return;
    }

    const assetCode = toUpperClean(
      selectedAddAsset.assetId || selectedAddAsset.id
    );
    const assetName = toUpperClean(selectedAddAsset.name);
    const qtyToLock = addUnitId ? 1 : parseInt(addQty, 10);

    if (addAvailableCount === 0) {
      setAddError(
        `NO AVAILABLE UNITS FOR ${assetCode} (${assetName}). Log a purchase first.`
      );
      return;
    }
    if (Number.isNaN(qtyToLock) || qtyToLock < 1) {
      setAddError('Quantity must be at least 1.');
      return;
    }
    if (qtyToLock > addAvailableCount) {
      setAddError(
        `Only ${addAvailableCount} AVAILABLE unit(s) for ${assetCode}.`
      );
      return;
    }

    const modelDetail = toUpperClean(addModel) || assetName;

    if (!onAssignUnit) {
      setAddError('Unit assignment handler is unavailable.');
      return;
    }

    setAddBusy(true);
    try {
      const res = await onAssignUnit({
        employeeId: normalized.id,
        employeeName: normalized.name,
        assetId: assetCode,
        masterAssetId: assetCode,
        assetName,
        modelDetail,
        unitIds: addUnitId ? [toUpperClean(addUnitId)] : [],
        qty: qtyToLock,
        date: getTodayISO(),
        notes: 'ASSIGNED FROM EMPLOYEE MODAL',
      });

      const lockedIds = (res?.lockedUnits || []).map((u) => u.unitId).join(', ');
      setFeedbackBanner({
        tone: 'emerald',
        text: `LOCKED & ASSIGNED ${qtyToLock}× ${assetName}${
          lockedIds ? ` (${lockedIds})` : ''
        } TO ${toUpperClean(displayName)}.`,
      });
      setShowAddForm(false);
      setAddAssetId('');
      setAddUnitId('');
      setAddModel('');
      setAddQty('1');
      setAddError('');
    } catch (err) {
      setAddError(
        err?.message || 'Unable to lock unit. Please check available stock.'
      );
    } finally {
      setAddBusy(false);
    }
  };

  const handleCopyAssetList = async () => {
    const lines = [];
    lines.push(
      `EMPLOYEE: ${toUpperClean(displayName)}${
        tag ? ` (${toUpperClean(tag)})` : ''
      } (${normalized.id})`
    );
    if (normalized.department) {
      lines.push(`DEPARTMENT: ${toUpperClean(normalized.department)}`);
    }
    if (normalized.phone) {
      lines.push(`PHONE: ${normalized.phone}`);
    }
    lines.push(`STATUS: ${toUpperClean(normalized.status)}`);
    lines.push(`ALLOTTED ITEMS: ${totalAllottedCount}`);
    lines.push('');

    if (unifiedItems.length === 0) {
      lines.push('NO ALLOTTED ITEMS.');
    } else {
      lines.push('ALLOTTED ITEMS:');
      for (const row of unifiedItems) {
        const sub = row.subtitle ? ` · ${row.subtitle}` : '';
        const qtyPart = row.qty > 1 ? ` (QTY: ${row.qty})` : '';
        const datePart = row.date ? ` · ${row.date}` : '';
        lines.push(
          `- [${row.badge}] ${row.title}${sub}${qtyPart}${datePart} · ${row.status}`
        );
      }
    }

    const summaryText = lines.join('\n');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summaryText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setFeedbackBanner({
        tone: 'slate',
        text: 'Could not access clipboard automatically.',
      });
    }
  };

  const inputClass =
    'w-full px-3 py-1.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00]';

  return (
    <Modal
      isOpen={Boolean(employee)}
      onClose={onClose}
      title={`${toUpperClean(displayName)} — ALLOTTED ASSETS`}
      subtitle={`${normalized.id}${tag ? ` · ${toUpperClean(tag)}` : ''}${
        normalized.department ? ` · ${toUpperClean(normalized.department)}` : ''
      }`}
      maxWidth="max-w-3xl w-[92vw]"
      headerClassName="px-5 py-3.5"
      bodyClassName="p-5 max-h-[82vh] overflow-y-auto"
    >
      <div className="space-y-3.5">
        {/* Employee Summary Bar */}
        <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] flex items-center justify-center text-sm font-extrabold shrink-0">
              {getInitials(displayName)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-base font-bold text-slate-900 truncate">
                  {toUpperClean(displayName)}
                </p>
                {tag && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-[10px] font-bold uppercase tracking-wide">
                    {toUpperClean(tag)}
                  </span>
                )}
                <StatusBadge status={normalized.status} className="uppercase" />
              </div>
              <div className="mt-1 flex items-center gap-2.5 text-xs text-slate-500 flex-wrap">
                <span className="font-mono font-semibold text-slate-700">
                  {normalized.id}
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {normalized.phone || '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <div className="px-3 py-1.5 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] text-center min-w-[96px]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A3412]">
                ALLOTTED ITEMS
              </p>
              <p className="text-lg font-extrabold text-[#EA580C] tabular-nums leading-tight">
                {totalAllottedCount}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyAssetList}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold tracking-wide transition-colors cursor-pointer ${
                copiedSummary
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
              }`}
              title="Copy formatted asset summary for WhatsApp or email"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>COPIED!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>COPY ASSET LIST</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs font-bold tracking-wide uppercase shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>ADD ITEM</span>
            </button>
          </div>
        </div>

        {/* Feedback Toast Banner */}
        {feedbackBanner && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
              feedbackBanner.tone === 'emerald'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : feedbackBanner.tone === 'rose'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedbackBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Damage Warning Banner */}
        {isDamaged && (
          <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-800">
              <span className="font-bold uppercase">DAMAGE / FLAGGED NOTICE:</span>{' '}
              One or more items assigned to {toUpperClean(displayName)} are flagged as damaged or in repair.
            </div>
          </div>
        )}

        {/* Collapsible Inline + ADD ITEM Form (Unified MA-XX Unit Lock) */}
        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="p-4 rounded-xl bg-[#FFF7ED]/70 border border-[#FED7AA] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#C2410C] flex items-center gap-1.5">
                <PackagePlus className="w-4 h-4" />
                ADD ALLOTTED ITEM (MA-XX UNIT LOCK)
              </p>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {addError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-bold uppercase text-slate-700">
                    ASSET (MA-XX) <span className="text-[#FF6B00]">*</span>
                  </label>
                  {selectedAddAsset && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                        addAvailableCount > 0
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {addAvailableCount} AVAILABLE
                    </span>
                  )}
                </div>
                <select
                  value={addAssetId}
                  onChange={(e) => {
                    setAddAssetId(e.target.value);
                    setAddUnitId('');
                    setAddQty('1');
                    if (addError) setAddError('');
                  }}
                  className={inputClass}
                >
                  <option value="">
                    {availableMasterAssets.length === 0
                      ? 'No available assets — go to Purchases'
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
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                  MODEL / DESCRIPTION (OPTIONAL)
                </label>
                <input
                  type="text"
                  value={addModel}
                  onChange={(e) => {
                    setAddModel(e.target.value);
                    if (addError) setAddError('');
                  }}
                  placeholder={
                    selectedAddAsset
                      ? `e.g. ASUS, HP (DEFAULT: ${toUpperClean(selectedAddAsset.name)})`
                      : 'e.g. ASUS, ZEBRONICS, HP PROBOOK'
                  }
                  className={`${inputClass} uppercase`}
                />
              </div>
            </div>

            {(availableMasterAssets.length === 0 ||
              (selectedAddAsset && addAvailableCount === 0) ||
              addExceedsAvailable) && (
              <div className="px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs text-rose-800">
                <span className="font-semibold">
                  {availableMasterAssets.length === 0
                    ? 'No AVAILABLE units left in inventory.'
                    : addExceedsAvailable
                    ? `Only ${addAvailableCount} AVAILABLE unit(s) for ${toUpperClean(selectedAddAsset.assetId || selectedAddAsset.id)}.`
                    : `0 AVAILABLE units for ${toUpperClean(selectedAddAsset.assetId || selectedAddAsset.id)}.`}
                </span>
                {onGoToPurchases && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToPurchases(selectedAddAsset || null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] text-white text-[11px] font-bold uppercase shrink-0 cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>GO TO PURCHASES</span>
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-bold uppercase text-slate-700">
                    UNIQUE UNIT ID
                  </label>
                  {selectedAddAsset && addAvailableCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                        addUnitId
                          ? 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {addUnitId ? 'MANUAL SELECT' : 'AUTO-PICK'}
                    </span>
                  )}
                </div>
                <select
                  value={addUnitId}
                  disabled={!selectedAddAsset || addAvailableCount === 0}
                  onChange={(e) => {
                    setAddUnitId(e.target.value);
                    if (e.target.value) setAddQty('1');
                    if (addError) setAddError('');
                  }}
                  className={`${inputClass} font-mono text-xs`}
                >
                  <option value="">
                    {addAvailableCount === 0
                      ? 'NO AVAILABLE UNITS'
                      : `AUTO-PICK NEXT AVAILABLE (${availableUnitsForAddAsset[0]?.unitId || '—'})`}
                  </option>
                  {availableUnitsForAddAsset.map((u) => (
                    <option key={u.unitId} value={u.unitId}>
                      MANUAL · {u.unitId} ({toUpperClean(u.location || 'STOCK')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-bold uppercase text-slate-700">
                    QUANTITY
                  </label>
                  {selectedAddAsset && addAvailableCount > 0 && !addUnitId && (
                    <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                      MAX: {addAvailableCount}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, addAvailableCount)}
                  step="1"
                  disabled={
                    !selectedAddAsset ||
                    addAvailableCount === 0 ||
                    Boolean(addUnitId)
                  }
                  value={addUnitId ? '1' : addQty}
                  onChange={(e) => {
                    setAddQty(e.target.value);
                    if (addError) setAddError('');
                  }}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
              {onGoToPurchases ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToPurchases(selectedAddAsset || null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#EA580C] hover:text-[#C2410C] hover:underline uppercase cursor-pointer"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>NEED MORE STOCK? GO TO PURCHASES</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 text-xs font-bold uppercase text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={
                    addBusy ||
                    !selectedAddAsset ||
                    addAvailableCount === 0 ||
                    addExceedsAvailable
                  }
                  className="px-3.5 py-1.5 text-xs font-bold uppercase text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg shadow-sm cursor-pointer"
                >
                  {addBusy ? 'LOCKING...' : 'SAVE ITEM'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Action Confirmation Panel (RETURN / DAMAGED) */}
        {pendingAction && (
          <form
            onSubmit={handleConfirmPendingAction}
            className={`p-4 rounded-xl border space-y-3 ${
              pendingAction.type === 'return'
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-rose-50/70 border-rose-200'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                {pendingAction.type === 'return' ? (
                  <RotateCcw className="w-4 h-4 text-emerald-700 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <div>
                  <p
                    className={`text-xs font-bold uppercase tracking-wider ${
                      pendingAction.type === 'return'
                        ? 'text-emerald-800'
                        : 'text-rose-800'
                    }`}
                  >
                    {pendingAction.type === 'return'
                      ? 'CONFIRM RETURN TO STOCK'
                      : 'CONFIRM MARK AS DAMAGED'}
                  </p>
                  <p className="text-xs text-slate-700 mt-0.5 font-semibold">
                    [{pendingAction.target.badge}] {pendingAction.target.title}
                    {pendingAction.target.subtitle
                      ? ` · ${pendingAction.target.subtitle}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingAction.type === 'return' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(pendingAction.target.qty || 1) > 1 && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                      QTY TO RETURN (MAX {pendingAction.target.qty})
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={pendingAction.target.qty}
                      step="1"
                      value={actionQty}
                      onChange={(e) => setActionQty(e.target.value)}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    RETURN DATE
                  </label>
                  <input
                    type="date"
                    value={actionDate}
                    onChange={(e) => setActionDate(e.target.value)}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div
                  className={
                    (pendingAction.target.qty || 1) > 1 ? '' : 'sm:col-span-2'
                  }
                >
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    CONDITION / NOTE
                  </label>
                  <input
                    type="text"
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    placeholder="e.g. WORKING FINE, RETURNED TO STORE"
                    className={`${inputClass} uppercase`}
                    autoFocus
                  />
                </div>
              </div>
            )}

            {pendingAction.type === 'damage' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                      ISSUE DESCRIPTION
                    </label>
                    <input
                      type="text"
                      value={damageIssue}
                      onChange={(e) => setDamageIssue(e.target.value)}
                      placeholder="e.g. SCREEN CRACKED, WIRE BROKEN"
                      className={`${inputClass} uppercase`}
                      autoFocus
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                        STATUS
                      </label>
                      <select
                        value={damageStatus}
                        onChange={(e) => setDamageStatus(e.target.value)}
                        className={inputClass}
                      >
                        <option value="Damaged">DAMAGED</option>
                        <option value="Repair">REPAIR</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                        EST. COST (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={damageCost}
                        onChange={(e) => setDamageCost(e.target.value)}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                      DATE
                    </label>
                    <input
                      type="date"
                      value={actionDate}
                      onChange={(e) => setActionDate(e.target.value)}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                      NOTES
                    </label>
                    <input
                      type="text"
                      value={actionNotes}
                      onChange={(e) => setActionNotes(e.target.value)}
                      placeholder="SERVICE CENTER / WARRANTY NOTE"
                      className={`${inputClass} uppercase`}
                    />
                  </div>
                </div>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="px-3 py-1.5 text-xs font-bold uppercase text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="submit"
                className={`px-3.5 py-1.5 text-xs font-bold uppercase text-white rounded-lg shadow-sm cursor-pointer ${
                  pendingAction.type === 'return'
                    ? 'bg-[#FF6B00] hover:bg-[#EA580C]'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {pendingAction.type === 'return'
                  ? 'CONFIRM RETURN'
                  : 'CONFIRM DAMAGED'}
              </button>
            </div>
          </form>
        )}

        {/* Single Unified ALLOTTED ITEMS List (Zero Duplicates) */}
        <div className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED]/30 overflow-hidden">
          <div className="px-4 py-2.5 bg-[#FFF7ED] border-b border-[#FED7AA]/80 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#9A3412] uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5 text-[#FF6B00]" />
              <span>ALLOTTED ITEMS</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-white text-[#EA580C] border border-[#FED7AA] text-[11px] font-extrabold tabular-nums">
              {totalAllottedCount}{' '}
              {totalAllottedCount === 1 ? 'ITEM' : 'ITEMS'}
            </span>
          </div>

          {unifiedItems.length === 0 ? (
            <div className="py-10 px-4 text-center bg-white">
              <Package className="w-7 h-7 mx-auto text-slate-300 mb-2" />
              <p className="text-xs font-bold uppercase text-slate-700">
                NO ALLOTTED ITEMS
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Use Assign &amp; Return or + ADD ITEM above to allot equipment.
              </p>
            </div>
          ) : (
            <div className="p-3 space-y-2 max-h-[360px] overflow-y-auto bg-[#FAFAFA]/70">
              {unifiedItems.map((row) => (
                <div
                  key={row.rowKey}
                  className="px-3.5 py-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#FED7AA] hover:bg-[#FFF7ED]/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] font-mono text-[11px] font-bold tabular-nums shrink-0">
                      {row.badge}
                    </span>
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 text-[13px]">
                        {row.title}
                      </span>
                      {row.subtitle && (
                        <span className="ml-1.5 text-slate-600 font-medium text-xs">
                          · {row.subtitle}
                        </span>
                      )}
                      {row.qty > 1 && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold tabular-nums">
                          QTY: {row.qty}
                        </span>
                      )}
                      {row.date && (
                        <span className="ml-2 text-[11px] text-slate-400 tabular-nums">
                          ({formatDisplayDate(row.date)})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <StatusBadge status={row.status} className="uppercase" />
                    <button
                      type="button"
                      onClick={() => openReturnPrompt(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold uppercase transition-colors cursor-pointer"
                      title={`Return ${row.badge} to Available stock`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>RETURN</span>
                    </button>
                    {row.status !== 'DAMAGED' && (
                      <button
                        type="button"
                        onClick={() => openDamagePrompt(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold uppercase transition-colors cursor-pointer"
                        title={`Flag ${row.badge} as damaged`}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        <span>DAMAGED</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
