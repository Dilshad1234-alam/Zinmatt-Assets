import React, { useEffect, useMemo, useState } from 'react';
import {
  Smartphone,
  BatteryCharging,
  Laptop,
  PlugZap,
  Mouse,
  Square,
  Headphones,
  Keyboard,
  Printer,
  PenTool,
  Package,
  PackagePlus,
  Phone,
  Pencil,
  Trash2,
  Plus,
  Check,
  X,
  AlertTriangle,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  Copy,
} from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { getTodayISO } from '../data/seedData';
import {
  ALLOTMENT_CATEGORIES,
  getEmployeeAllottedCount,
  hasEmployeeDamageFlag,
  normalizeEmployee,
  splitEmployeeNameAndTag,
} from '../data/employeeAllotmentsData';
import { formatINR, getInitials, toUpperClean } from '../utils/formatters';

const CATEGORY_ICONS = {
  mobile: Smartphone,
  mobileCharger: BatteryCharging,
  laptop: Laptop,
  laptopCharger: PlugZap,
  mouse: Mouse,
  mousePad: Square,
  earphone: Headphones,
  keyboard: Keyboard,
  printer: Printer,
  pentab: PenTool,
};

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
    cleaned === 'headphones'
  ) {
    return ALLOTMENT_CATEGORIES.find((c) => c.key === 'earphone');
  }
  return null;
}

export default function EmployeeAssetsModal({
  employee,
  individualAssets = [],
  onClose,
  onUpdateEmployee,
  onReturnAllottedItem,
  onMarkItemDamaged,
}) {
  const [editingKey, setEditingKey] = useState(null);
  const [editDraft, setEditDraft] = useState({
    category: '',
    model: '',
    qty: 1,
    code: '',
    inUse: true,
  });

  const [editingAdditionalIdx, setEditingAdditionalIdx] = useState(null);
  const [additionalDraft, setAdditionalDraft] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [addCategoryText, setAddCategoryText] = useState('');
  const [addModel, setAddModel] = useState('');
  const [addQty, setAddQty] = useState('1');
  const [addCode, setAddCode] = useState('');
  const [addInUse, setAddInUse] = useState(true);
  const [addError, setAddError] = useState('');

  // Action confirmation panel state: { type: 'return' | 'damage' | 'delete', target }
  const [pendingAction, setPendingAction] = useState(null);
  const [actionQty, setActionQty] = useState('1');
  const [actionDate, setActionDate] = useState(() => getTodayISO());
  const [actionNotes, setActionNotes] = useState('');
  const [damageIssue, setDamageIssue] = useState('');
  const [damageStatus, setDamageStatus] = useState('Damaged');
  const [damageCost, setDamageCost] = useState('0');
  const [damageRemoveFromUse, setDamageRemoveFromUse] = useState(true);

  const [feedbackBanner, setFeedbackBanner] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    setEditingKey(null);
    setEditingAdditionalIdx(null);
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

  if (!normalized) return null;

  const { displayName, tag } = splitEmployeeNameAndTag(normalized.name);
  const totalAllottedCount = getEmployeeAllottedCount(normalized);
  const isDamaged = hasEmployeeDamageFlag(normalized);

  const assignedCategories = ALLOTMENT_CATEGORIES.filter((cat) =>
    Boolean(normalized.assets[cat.key])
  );
  const customItems = normalized.assets.custom || [];
  const additionalItems = normalized.assets.additional || [];
  const totalCategoryCards = assignedCategories.length + customItems.length;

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

  const openReturnPrompt = (target) => {
    setEditingKey(null);
    setEditingAdditionalIdx(null);
    setShowAddForm(false);
    setPendingAction({ type: 'return', target });
    setActionQty('1');
    setActionDate(getTodayISO());
    setActionNotes('');
  };

  const openDamagePrompt = (target) => {
    setEditingKey(null);
    setEditingAdditionalIdx(null);
    setShowAddForm(false);
    setPendingAction({ type: 'damage', target });
    setActionDate(getTodayISO());
    setDamageIssue(toUpperClean(`${target.categoryLabel} DAMAGED — ${target.model}`));
    setDamageStatus('Damaged');
    setDamageCost('0');
    setDamageRemoveFromUse(true);
    setActionNotes('');
  };

  const openDeletePrompt = (target) => {
    setEditingKey(null);
    setEditingAdditionalIdx(null);
    setShowAddForm(false);
    setPendingAction({ type: 'delete', target });
  };

  const handleConfirmPendingAction = (e) => {
    if (e) e.preventDefault();
    if (!pendingAction) return;
    const { type, target } = pendingAction;

    if (type === 'delete') {
      if (target.kind === 'standard') {
        commitAssetsUpdate({
          ...normalized.assets,
          [target.categoryKey]: null,
        });
      } else if (target.kind === 'custom') {
        commitAssetsUpdate({
          ...normalized.assets,
          custom: customItems.filter((item) => item.id !== target.customId),
        });
      } else if (target.kind === 'additional') {
        commitAssetsUpdate({
          ...normalized.assets,
          additional: additionalItems.filter(
            (_, idx) => idx !== target.additionalIdx
          ),
        });
      }
      setFeedbackBanner({
        tone: 'slate',
        text: `Removed "${target.model}" from ${displayName}.`,
      });
      setPendingAction(null);
      return;
    }

    if (type === 'return') {
      const qtyToReturn = Math.min(
        target.maxQty,
        Math.max(1, parseInt(actionQty, 10) || 1)
      );
      const result = onReturnAllottedItem?.({
        employeeId: normalized.id,
        employeeName: normalized.name,
        kind: target.kind,
        categoryKey: target.categoryKey || '',
        categoryLabel: target.categoryLabel,
        customId: target.customId || '',
        additionalIdx: target.additionalIdx,
        model: target.model,
        qty: qtyToReturn,
        date: actionDate || getTodayISO(),
        notes: toUpperClean(actionNotes),
      });
      setFeedbackBanner({
        tone: 'emerald',
        text: result?.matchedName
          ? `Returned ${qtyToReturn}× ${target.model} to Master Inventory Stock (${result.matchedName}) & logged in Handover History.`
          : `Returned ${qtyToReturn}× ${target.model} to stock & logged in Handover History.`,
      });
      setPendingAction(null);
      return;
    }

    if (type === 'damage') {
      onMarkItemDamaged?.({
        employeeId: normalized.id,
        employeeName: normalized.name,
        kind: target.kind,
        categoryKey: target.categoryKey || '',
        categoryLabel: target.categoryLabel,
        customId: target.customId || '',
        additionalIdx: target.additionalIdx,
        model: target.model,
        date: actionDate || getTodayISO(),
        issue:
          toUpperClean(damageIssue) ||
          toUpperClean(`${target.categoryLabel} DAMAGED (${target.model})`),
        status: damageStatus,
        cost: Math.max(0, Number(damageCost) || 0),
        removeFromActiveUse: damageRemoveFromUse,
        notes: toUpperClean(actionNotes),
      });
      setFeedbackBanner({
        tone: 'rose',
        text: `Flagged "${target.model}" as ${damageStatus} and logged in Repair & Maintenance.`,
      });
      setPendingAction(null);
    }
  };

  const startEditCategory = (catKey) => {
    const item = normalized.assets[catKey];
    if (!item) return;
    setPendingAction(null);
    setEditingKey(catKey);
    setEditDraft({
      category: '',
      model: item.model || '',
      qty: item.qty || 1,
      code: item.code || '',
      inUse: item.inUse !== false,
    });
  };

  const saveEditCategory = (cat) => {
    if (!editDraft.model.trim()) return;
    const nextAssets = {
      ...normalized.assets,
      [cat.key]: {
        model: toUpperClean(editDraft.model),
        qty: Math.max(1, parseInt(editDraft.qty, 10) || 1),
        inUse: Boolean(editDraft.inUse),
        ...(cat.hasCode ? { code: toUpperClean(editDraft.code) } : {}),
      },
    };
    commitAssetsUpdate(nextAssets);
    setEditingKey(null);
  };

  const startEditCustom = (item) => {
    setPendingAction(null);
    setEditingKey(`custom:${item.id}`);
    setEditDraft({
      category: item.category || '',
      model: item.model || '',
      qty: item.qty || 1,
      code: item.code || '',
      inUse: item.inUse !== false,
    });
  };

  const saveEditCustom = (customId) => {
    if (!editDraft.category.trim() || !editDraft.model.trim()) return;
    const nextCustom = customItems.map((item) =>
      item.id === customId
        ? {
            ...item,
            category: toUpperClean(editDraft.category),
            model: toUpperClean(editDraft.model),
            qty: Math.max(1, parseInt(editDraft.qty, 10) || 1),
            inUse: Boolean(editDraft.inUse),
            code: toUpperClean(editDraft.code),
          }
        : item
    );
    commitAssetsUpdate({
      ...normalized.assets,
      custom: nextCustom,
    });
    setEditingKey(null);
  };

  const saveEditAdditional = (idx) => {
    const trimmed = toUpperClean(additionalDraft);
    if (!trimmed) return;
    const nextAdditional = additionalItems.map((val, i) =>
      i === idx ? trimmed : val
    );
    commitAssetsUpdate({
      ...normalized.assets,
      additional: nextAdditional,
    });
    setEditingAdditionalIdx(null);
  };

  const openAddForm = () => {
    setPendingAction(null);
    setAddCategoryText('');
    setAddModel('');
    setAddQty('1');
    setAddCode('');
    setAddInUse(true);
    setAddError('');
    setShowAddForm(true);
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    const trimmedCategory = toUpperClean(addCategoryText);
    const trimmedModel = toUpperClean(addModel);

    if (!trimmedCategory) {
      setAddError('Please enter a category (e.g. Mouse, Webcam, Laptop).');
      return;
    }
    if (!trimmedModel) {
      setAddError('Please enter a model name or item description.');
      return;
    }

    const matchedStandard = matchStandardCategory(trimmedCategory);

    if (matchedStandard) {
      commitAssetsUpdate({
        ...normalized.assets,
        [matchedStandard.key]: {
          model: trimmedModel,
          qty: Math.max(1, parseInt(addQty, 10) || 1),
          inUse: Boolean(addInUse),
          ...(matchedStandard.hasCode ? { code: toUpperClean(addCode) } : {}),
        },
      });
    } else {
      const newCustomItem = {
        id: `CUS-${Date.now()}`,
        category: trimmedCategory,
        model: trimmedModel,
        qty: Math.max(1, parseInt(addQty, 10) || 1),
        inUse: Boolean(addInUse),
        code: toUpperClean(addCode),
      };
      commitAssetsUpdate({
        ...normalized.assets,
        custom: [...customItems, newCustomItem],
      });
    }

    setShowAddForm(false);
    setAddCategoryText('');
    setAddModel('');
    setAddCode('');
    setAddError('');
  };

  const handleCopyAssetList = async () => {
    const lines = [];
    lines.push(
      `EMPLOYEE: ${toUpperClean(displayName)}${tag ? ` (${toUpperClean(tag)})` : ''} (${normalized.id})`
    );
    if (normalized.department) {
      lines.push(`DEPARTMENT: ${toUpperClean(normalized.department)}`);
    }
    if (normalized.phone) {
      lines.push(`PHONE: ${normalized.phone}`);
    }
    lines.push(`STATUS: ${toUpperClean(normalized.status)}`);
    lines.push(`TOTAL ALLOTTED ITEMS: ${totalAllottedCount}`);
    lines.push('');

    const itemLines = [];
    for (const cat of assignedCategories) {
      const item = normalized.assets[cat.key];
      if (!item) continue;
      const qty = Math.max(1, Number(item.qty) || 1);
      const useText = item.inUse === false ? 'NOT IN USE' : 'IN USE';
      const codeText = item.code ? ` · CODE: ${toUpperClean(item.code)}` : '';
      itemLines.push(
        `- ${toUpperClean(cat.label)}: ${toUpperClean(item.model)} (QTY: ${qty}${codeText} · ${useText})`
      );
    }

    for (const item of customItems) {
      const qty = Math.max(1, Number(item.qty) || 1);
      const useText = item.inUse === false ? 'NOT IN USE' : 'IN USE';
      const codeText = item.code ? ` · CODE: ${toUpperClean(item.code)}` : '';
      itemLines.push(
        `- ${toUpperClean(item.category)}: ${toUpperClean(item.model)} (QTY: ${qty}${codeText} · ${useText})`
      );
    }

    for (const extra of additionalItems) {
      itemLines.push(`- ADDITIONAL GEAR: ${toUpperClean(extra)}`);
    }

    for (const asset of individualAssets) {
      itemLines.push(
        `- ${toUpperClean(asset.category || 'TRACKED ASSET')}: ${toUpperClean(asset.name)} (${toUpperClean(asset.id)}${asset.serialNumber ? ` · SN: ${toUpperClean(asset.serialNumber)}` : ''})`
      );
    }

    if (itemLines.length === 0) {
      lines.push('NO ALLOTTED ITEMS.');
    } else {
      lines.push('ALLOTTED ITEMS:');
      lines.push(...itemLines);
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

  const matchedPreviewCat = matchStandardCategory(addCategoryText);

  const inputClass =
    'w-full px-3 py-1.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00]';

  return (
    <Modal
      isOpen={Boolean(employee)}
      onClose={onClose}
      title={`${displayName}'s Allotted Assets`}
      subtitle={`${normalized.id}${tag ? ` · ${tag}` : ''}${
        normalized.department ? ` · ${normalized.department}` : ''
      }`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Employee Summary Banner */}
        <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] flex items-center justify-center text-sm font-extrabold shrink-0">
              {getInitials(displayName)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-base font-bold text-slate-900 truncate">
                  {displayName}
                </p>
                {tag && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-[11px] font-bold uppercase tracking-wide">
                    {tag}
                  </span>
                )}
                <StatusBadge status={normalized.status} className="uppercase" />
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-slate-500 flex-wrap">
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

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="px-3.5 py-2 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A3412]">
                Allotted Items
              </p>
              <p className="text-lg font-extrabold text-[#EA580C] tabular-nums leading-tight">
                {totalAllottedCount}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyAssetList}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold tracking-wide transition-colors cursor-pointer ${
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs font-semibold shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Item</span>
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
          <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-800">
              <span className="font-bold">Damage / Flagged Notice:</span> One or
              more items assigned to {displayName} are flagged as damaged. Edit
              or return the item once serviced or replaced.
            </div>
          </div>
        )}

        {/* Action Confirmation Panel (Return to Stock / Mark Damaged / Delete) */}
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
                ) : pendingAction.type === 'damage' ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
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
                      ? 'Confirm Return to Stock'
                      : pendingAction.type === 'damage'
                      ? 'Confirm Mark as Damaged'
                      : 'Confirm Remove Item'}
                  </p>
                  <p className="text-xs text-slate-700 mt-0.5">
                    <span className="font-bold">
                      {pendingAction.target.categoryLabel}:
                    </span>{' '}
                    {pendingAction.target.model}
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
              <>
                <p className="text-xs text-emerald-800/90">
                  This will remove/decrement this item from {displayName},
                  increment <strong>Stock</strong> in Master Inventory, and log
                  a <strong>Return asset</strong> entry in Handover History.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {pendingAction.target.maxQty > 1 && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Qty to Return (max {pendingAction.target.maxQty})
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={pendingAction.target.maxQty}
                        step="1"
                        value={actionQty}
                        onChange={(e) => setActionQty(e.target.value)}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Return Date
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
                      pendingAction.target.maxQty > 1 ? '' : 'sm:col-span-2'
                    }
                  >
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Condition / Note (optional)
                    </label>
                    <input
                      type="text"
                      value={actionNotes}
                      onChange={(e) => setActionNotes(e.target.value)}
                      placeholder="e.g. Working fine, returned to store"
                      className={inputClass}
                      autoFocus
                    />
                  </div>
                </div>
              </>
            )}

            {pendingAction.type === 'damage' && (
              <>
                <p className="text-xs text-rose-800/90">
                  This will flag the item as damaged on {displayName}, set
                  employee status to <strong>Flagged/Damage</strong>, and log a
                  record in <strong>Repair &amp; Maintenance</strong>.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Issue Description
                    </label>
                    <input
                      type="text"
                      value={damageIssue}
                      onChange={(e) => setDamageIssue(e.target.value)}
                      placeholder="e.g. Screen cracked, wire broken"
                      className={inputClass}
                      autoFocus
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Log Status
                      </label>
                      <select
                        value={damageStatus}
                        onChange={(e) => setDamageStatus(e.target.value)}
                        className={inputClass}
                      >
                        <option value="Damaged">Damaged</option>
                        <option value="Repair">Repair</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Est. Cost (₹)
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={actionDate}
                      onChange={(e) => setActionDate(e.target.value)}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Notes (optional)
                    </label>
                    <input
                      type="text"
                      value={actionNotes}
                      onChange={(e) => setActionNotes(e.target.value)}
                      placeholder="Service center / warranty note"
                      className={inputClass}
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={damageRemoveFromUse}
                    onChange={(e) => setDamageRemoveFromUse(e.target.checked)}
                    className="rounded border-slate-300 text-[#FF6B00] focus:ring-[#FF6B00]"
                  />
                  <span>Remove from active use (mark as &ldquo;Not in Use&rdquo;)</span>
                </label>
              </>
            )}

            {pendingAction.type === 'delete' && (
              <p className="text-xs text-rose-800/90">
                Permanently remove this allotted item from {displayName} without
                adding it to Master Inventory Stock? (Use{' '}
                <strong>Return to Stock</strong> instead if the item was
                returned.)
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`px-3.5 py-1.5 text-xs font-semibold text-white rounded-lg shadow-sm cursor-pointer ${
                  pendingAction.type === 'return'
                    ? 'bg-[#FF6B00] hover:bg-[#EA580C]'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {pendingAction.type === 'return'
                  ? 'Confirm Return to Stock'
                  : pendingAction.type === 'damage'
                  ? 'Confirm Mark Damaged'
                  : 'Remove Item'}
              </button>
            </div>
          </form>
        )}

        {/* Inline Add Asset Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="p-4 rounded-xl bg-[#FFF7ED]/70 border border-[#FED7AA] space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-[#C2410C] flex items-center gap-1.5">
                <PackagePlus className="w-4 h-4" />
                Add or Update Allotted Asset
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
              <p className="text-xs font-semibold text-rose-600">{addError}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Category <span className="text-[#FF6B00]">*</span>
                </label>
                <input
                  type="text"
                  value={addCategoryText}
                  onChange={(e) => setAddCategoryText(e.target.value)}
                  placeholder="e.g. Mouse, Laptop, Webcam, Ring Light"
                  className={inputClass}
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Model Name <span className="text-[#FF6B00]">*</span>
                </label>
                <input
                  type="text"
                  value={addModel}
                  onChange={(e) => setAddModel(e.target.value)}
                  placeholder="e.g. ASUS Vivobook 15, POCO M7 Pro"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={addQty}
                  onChange={(e) => setAddQty(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              {matchedPreviewCat?.hasCode && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Asset Code
                  </label>
                  <input
                    type="text"
                    value={addCode}
                    onChange={(e) => setAddCode(e.target.value)}
                    placeholder="e.g. PT-001"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Use Status
                </label>
                <select
                  value={addInUse ? 'yes' : 'no'}
                  onChange={(e) => setAddInUse(e.target.value === 'yes')}
                  className={inputClass}
                >
                  <option value="yes">In Use</option>
                  <option value="no">Not in Use</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] rounded-lg shadow-sm cursor-pointer"
              >
                Save Item
              </button>
            </div>
          </form>
        )}

        {/* Standard + Custom Category Cards */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Allotted Devices &amp; Accessories ({totalCategoryCards}{' '}
              {totalCategoryCards === 1 ? 'category' : 'categories'})
            </h3>
          </div>

          {totalCategoryCards === 0 && additionalItems.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
              <p className="text-sm font-semibold text-slate-700">
                No allotted assets recorded yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Click &ldquo;+ Add Item&rdquo; above to assign devices to{' '}
                {displayName}.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {assignedCategories.map((cat) => {
                const item = normalized.assets[cat.key];
                const Icon = CATEGORY_ICONS[cat.key] || Laptop;
                const isEditing = editingKey === cat.key;
                const itemDamaged = /damage/i.test(item.model || '');

                const targetPayload = {
                  kind: 'standard',
                  categoryKey: cat.key,
                  categoryLabel: cat.label,
                  model: item.model,
                  maxQty: Math.max(1, Number(item.qty) || 1),
                };

                return (
                  <div
                    key={cat.key}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      itemDamaged
                        ? 'bg-rose-50/50 border-rose-200'
                        : 'bg-white border-[#E5E7EB] hover:border-slate-300'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#EA580C]">
                          <Icon className="w-4 h-4" />
                          <span>Edit {cat.label}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-6">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Model Name
                            </label>
                            <input
                              type="text"
                              value={editDraft.model}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  model: e.target.value,
                                }))
                              }
                              className={inputClass}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Qty
                            </label>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={editDraft.qty}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  qty: e.target.value,
                                }))
                              }
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Use Status
                            </label>
                            <select
                              value={editDraft.inUse ? 'yes' : 'no'}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  inUse: e.target.value === 'yes',
                                }))
                              }
                              className={inputClass}
                            >
                              <option value="yes">In Use</option>
                              <option value="no">Not in Use</option>
                            </select>
                          </div>
                          {cat.hasCode && (
                            <div className="sm:col-span-6">
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Asset Code
                              </label>
                              <input
                                type="text"
                                value={editDraft.code}
                                onChange={(e) =>
                                  setEditDraft((prev) => ({
                                    ...prev,
                                    code: e.target.value,
                                  }))
                                }
                                placeholder="Optional code"
                                className={`${inputClass} font-mono`}
                              />
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingKey(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditCategory(cat)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                              itemDamaged
                                ? 'bg-rose-100 text-rose-600'
                                : 'bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                {cat.label}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums">
                                Qty: {item.qty}
                              </span>
                              {cat.hasCode && item.code && (
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[11px] font-semibold">
                                  Code: {item.code}
                                </span>
                              )}
                              {itemDamaged && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold">
                                  <AlertTriangle className="w-3 h-3" />
                                  DAMAGED
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-sm font-bold mt-0.5 break-words ${
                                itemDamaged
                                  ? 'text-rose-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {item.model}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap shrink-0">
                          <StatusBadge
                            status={item.inUse ? 'In Use' : 'Not in Use'}
                          />
                          <button
                            type="button"
                            onClick={() => openReturnPrompt(targetPayload)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 transition-colors cursor-pointer"
                            title="Return to Stock"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Return</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openDamagePrompt(targetPayload)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 transition-colors cursor-pointer"
                            title="Mark Damaged"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Damage</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditCategory(cat.key)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                            title={`Edit ${cat.label}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeletePrompt(targetPayload)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title={`Delete ${cat.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Custom Typed Category Cards */}
              {customItems.map((item) => {
                const isEditing = editingKey === `custom:${item.id}`;
                const itemDamaged =
                  /damage/i.test(item.model || '') ||
                  /damage/i.test(item.category || '');

                const targetPayload = {
                  kind: 'custom',
                  customId: item.id,
                  categoryLabel: item.category,
                  model: item.model,
                  maxQty: Math.max(1, Number(item.qty) || 1),
                };

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      itemDamaged
                        ? 'bg-rose-50/50 border-rose-200'
                        : 'bg-white border-[#E5E7EB] hover:border-slate-300'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#EA580C]">
                          <Package className="w-4 h-4" />
                          <span>Edit Item</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Category
                            </label>
                            <input
                              type="text"
                              value={editDraft.category}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  category: e.target.value,
                                }))
                              }
                              className={inputClass}
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Model Name
                            </label>
                            <input
                              type="text"
                              value={editDraft.model}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  model: e.target.value,
                                }))
                              }
                              className={inputClass}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Qty
                            </label>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={editDraft.qty}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  qty: e.target.value,
                                }))
                              }
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Status
                            </label>
                            <select
                              value={editDraft.inUse ? 'yes' : 'no'}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  inUse: e.target.value === 'yes',
                                }))
                              }
                              className={inputClass}
                            >
                              <option value="yes">In Use</option>
                              <option value="no">Not in Use</option>
                            </select>
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingKey(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditCustom(item.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                              itemDamaged
                                ? 'bg-rose-100 text-rose-600'
                                : 'bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5]'
                            }`}
                          >
                            <Package className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                {item.category}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums">
                                Qty: {item.qty}
                              </span>
                              {itemDamaged && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold">
                                  <AlertTriangle className="w-3 h-3" />
                                  DAMAGED
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-sm font-bold mt-0.5 break-words ${
                                itemDamaged
                                  ? 'text-rose-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {item.model}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap shrink-0">
                          <StatusBadge
                            status={item.inUse ? 'In Use' : 'Not in Use'}
                          />
                          <button
                            type="button"
                            onClick={() => openReturnPrompt(targetPayload)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 transition-colors cursor-pointer"
                            title="Return to Stock"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Return</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openDamagePrompt(targetPayload)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 transition-colors cursor-pointer"
                            title="Mark Damaged"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Damage</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditCustom(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                            title={`Edit ${item.category}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeletePrompt(targetPayload)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title={`Delete ${item.category}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Additional Assets Section */}
        {additionalItems.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" />
              Additional Assets ({additionalItems.length})
            </h3>
            <div className="space-y-2">
              {additionalItems.map((extra, idx) => {
                const extraDamaged = /damage/i.test(extra || '');
                const targetPayload = {
                  kind: 'additional',
                  additionalIdx: idx,
                  categoryLabel: 'Additional Gear',
                  model: extra,
                  maxQty: 1,
                };
                return (
                  <div
                    key={`${extra}-${idx}`}
                    className={`px-3.5 py-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      extraDamaged
                        ? 'bg-rose-50/60 border-rose-200'
                        : 'bg-[#FFF7ED]/50 border-[#FED7AA]'
                    }`}
                  >
                    {editingAdditionalIdx === idx ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={additionalDraft}
                          onChange={(e) => setAdditionalDraft(e.target.value)}
                          className={inputClass}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => saveEditAdditional(idx)}
                          className="p-1.5 rounded-lg bg-[#FF6B00] text-white hover:bg-[#EA580C] cursor-pointer"
                          title="Save"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingAdditionalIdx(null)}
                          className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                          <span
                            className={`text-sm font-semibold break-words ${
                              extraDamaged ? 'text-rose-700' : 'text-slate-900'
                            }`}
                          >
                            {extra}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200 text-[11px] font-bold tabular-nums">
                            Qty: 1
                          </span>
                          <StatusBadge
                            status={extraDamaged ? 'Damaged' : 'In Use'}
                          />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openReturnPrompt(targetPayload)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 transition-colors cursor-pointer"
                            title="Return to Stock"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Return</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openDamagePrompt(targetPayload)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 transition-colors cursor-pointer"
                            title="Mark Damaged"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Damage</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPendingAction(null);
                              setEditingAdditionalIdx(idx);
                              setAdditionalDraft(extra);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#EA580C] hover:bg-white transition-colors cursor-pointer"
                            title="Edit additional asset"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeletePrompt(targetPayload)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Delete additional asset"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Handover-tracked Individual Assets (if any linked via Assign & Return) */}
        {individualAssets.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Individual Tracked Assets ({individualAssets.length})
            </h3>
            <div className="divide-y divide-slate-100 border border-[#E5E7EB] rounded-xl overflow-hidden">
              {individualAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="p-3 flex items-center justify-between gap-3 bg-white"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {asset.name}{' '}
                      <span className="font-mono text-xs text-slate-500">
                        ({asset.id})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {asset.category} · Serial:{' '}
                      <span className="font-mono">{asset.serialNumber}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatINR(asset.cost)}
                    </p>
                    <StatusBadge status={asset.status} className="mt-1" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
