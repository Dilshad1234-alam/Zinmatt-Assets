import React, { useEffect, useMemo, useState } from 'react';
import Modal from './Modal';
import {
  LOCATION_COLUMNS,
  getAssetTotal,
  normalizeMasterAsset,
} from '../data/masterAssetsData';
import { formatINR, toUpperClean } from '../utils/formatters';

function suggestNextMasterId(existingMasterAssets) {
  let maxNum = 0;
  for (const item of existingMasterAssets) {
    const match = /^MA-(\d+)$/i.exec(item.id || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `MA-${String(maxNum + 1).padStart(2, '0')}`;
}

const EMPTY_COUNTS = {
  aBlock: 0,
  bBlock: 0,
  cBlock: 0,
  lansloom: 0,
  registeredOffice: 0,
  stock: 0,
};

export default function MasterAssetModal({
  isOpen,
  onClose,
  onSave,
  editingItem = null,
  existingMasterAssets = [],
}) {
  const isEditMode = Boolean(editingItem);
  const [name, setName] = useState('');
  const [unitAmount, setUnitAmount] = useState('0');
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingItem) {
      setName(editingItem.name || '');
      setUnitAmount(String(Math.max(0, Number(editingItem.unitAmount) || 0)));
      setCounts({
        aBlock: editingItem.aBlock ?? 0,
        bBlock: editingItem.bBlock ?? 0,
        cBlock: editingItem.cBlock ?? 0,
        lansloom: editingItem.lansloom ?? 0,
        registeredOffice: editingItem.registeredOffice ?? 0,
        stock: editingItem.stock ?? 0,
      });
    } else {
      setName('');
      setUnitAmount('0');
      setCounts({ ...EMPTY_COUNTS });
    }
    setError('');
  }, [isOpen, editingItem]);

  const calculatedTotal = useMemo(() => {
    return getAssetTotal(counts);
  }, [counts]);

  const numericUnitAmount = useMemo(() => {
    const n = Number(unitAmount);
    return Number.isNaN(n) || n < 0 ? 0 : n;
  }, [unitAmount]);

  const calculatedValue = calculatedTotal * numericUnitAmount;

  const handleCountChange = (key, rawValue) => {
    if (rawValue === '') {
      setCounts((prev) => ({ ...prev, [key]: '' }));
      return;
    }
    const parsed = parseInt(rawValue, 10);
    setCounts((prev) => ({
      ...prev,
      [key]: Number.isNaN(parsed) ? 0 : Math.max(0, parsed),
    }));
  };

  const handleUnitAmountChange = (rawValue) => {
    if (rawValue === '') {
      setUnitAmount('');
      return;
    }
    const parsed = Number(rawValue);
    if (Number.isNaN(parsed)) return;
    setUnitAmount(parsed < 0 ? '0' : rawValue);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedName = toUpperClean(name);
    if (!trimmedName) {
      setError('Please enter an asset name.');
      return;
    }

    const parsedUnit = unitAmount === '' ? 0 : Number(unitAmount);
    if (Number.isNaN(parsedUnit) || parsedUnit < 0) {
      setError('Please enter a valid unit amount (0 or greater).');
      return;
    }

    const normalized = {};
    for (const col of LOCATION_COLUMNS) {
      normalized[col.key] = Math.max(0, parseInt(counts[col.key], 10) || 0);
    }

    onSave(
      normalizeMasterAsset({
        id: isEditMode
          ? editingItem.id
          : suggestNextMasterId(existingMasterAssets),
        name: trimmedName,
        ...normalized,
        unitAmount: parsedUnit,
      })
    );
    onClose();
  };

  const inputClass =
    'w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] transition-colors';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditMode ? 'Edit Master Asset' : 'Add Master Asset'}
      subtitle={
        isEditMode
          ? `Update office-wise counts and pricing for ${editingItem.id}. Totals update automatically.`
          : 'Add a new item to the office-wise master inventory.'
      }
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Asset Name <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Ergonomic Office Chair"
              className={inputClass}
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Unit Amount (₹)
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={unitAmount}
              onChange={(e) => handleUnitAmountChange(e.target.value)}
              placeholder="0"
              className={`${inputClass} tabular-nums font-semibold`}
            />
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-700 mb-2">
            Office-wise Quantities
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {LOCATION_COLUMNS.map((col) => (
              <div
                key={col.key}
                className="p-2.5 rounded-lg bg-[#FAFAFA] border border-[#E5E7EB]"
              >
                <label className="block text-[11px] font-semibold text-slate-600 mb-1 truncate">
                  {col.label}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={counts[col.key]}
                  onChange={(e) => handleCountChange(col.key, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-md tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00]"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Live Auto-Calculated Qty & Value Preview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="px-4 py-3 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#9A3412]">
                Auto-Calculated Total Qty
              </p>
              <p className="text-[11px] text-[#C2410C]/80 mt-0.5">
                Across all 6 offices &amp; stock
              </p>
            </div>
            <span className="inline-flex items-center justify-center min-w-[42px] px-3 py-1 rounded-full bg-[#FF6B00] text-white text-sm font-extrabold tabular-nums shadow-sm shrink-0">
              {calculatedTotal.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="px-4 py-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-emerald-900">
                Auto-Calculated Value
              </p>
              <p className="text-[11px] text-emerald-700/80 mt-0.5 tabular-nums">
                {calculatedTotal.toLocaleString('en-IN')} ×{' '}
                {formatINR(numericUnitAmount)}
              </p>
            </div>
            <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-emerald-600 text-white text-sm font-extrabold tabular-nums shadow-sm shrink-0">
              {formatINR(calculatedValue)}
            </span>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] rounded-lg shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
          >
            {isEditMode ? 'Update Asset' : 'Save Asset'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
