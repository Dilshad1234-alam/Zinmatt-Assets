import React, { useEffect, useState } from 'react';
import { ShoppingCart, Plus, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { getTodayISO } from '../data/seedData';
import { formatDisplayDate, formatINR, toUpperClean } from '../utils/formatters';

export default function Purchases({
  purchases,
  masterAssets = [],
  prefillAsset = null,
  onConsumePrefillAsset,
  onAddPurchase,
  onUpdatePurchase,
  onDeletePurchase,
  isModalOpen,
  onOpenModal,
  onCloseModal,
}) {
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [purchaseToDelete, setPurchaseToDelete] = useState(null);

  const [linkedAssetId, setLinkedAssetId] = useState('');
  const [date, setDate] = useState(() => getTodayISO());
  const [item, setItem] = useState('');
  const [vendor, setVendor] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const modalVisible = isModalOpen || Boolean(editingPurchase);

  useEffect(() => {
    if (editingPurchase) {
      setLinkedAssetId('');
      setDate(editingPurchase.date || getTodayISO());
      setItem(editingPurchase.item || '');
      setVendor(editingPurchase.vendor || '');
      setQuantity(String(editingPurchase.quantity ?? 1));
      setUnitCost(String(editingPurchase.unitCost ?? 0));
      setNotes(editingPurchase.notes || '');
      setError('');
    } else if (isModalOpen) {
      const preCode = prefillAsset
        ? toUpperClean(prefillAsset.assetId || prefillAsset.id)
        : '';
      setLinkedAssetId(preCode);
      setDate(getTodayISO());
      setItem(prefillAsset ? toUpperClean(prefillAsset.name) : '');
      setVendor('');
      setQuantity('1');
      setUnitCost(
        prefillAsset && Number(prefillAsset.unitAmount) > 0
          ? String(prefillAsset.unitAmount)
          : ''
      );
      setNotes('');
      setError('');
      if (prefillAsset) onConsumePrefillAsset?.();
    }
  }, [isModalOpen, editingPurchase, prefillAsset, onConsumePrefillAsset]);

  const totalSpend = purchases.reduce(
    (sum, p) => sum + (Number(p.quantity) || 0) * (Number(p.unitCost) || 0),
    0
  );

  const previewTotal =
    Math.max(0, Number(quantity) || 0) * Math.max(0, Number(unitCost) || 0);

  const closeAnyModal = () => {
    setEditingPurchase(null);
    onCloseModal();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedItem = toUpperClean(item);
    const trimmedVendor = toUpperClean(vendor);
    const qty = Number(quantity);
    const cost = Number(unitCost);

    if (!trimmedItem) {
      setError('Please enter the purchased item name.');
      return;
    }
    if (!trimmedVendor) {
      setError('Please enter the vendor name.');
      return;
    }
    if (Number.isNaN(qty) || qty <= 0) {
      setError('Quantity must be at least 1.');
      return;
    }
    if (Number.isNaN(cost) || cost < 0 || unitCost === '') {
      setError('Please enter a valid unit cost.');
      return;
    }

    const payload = {
      date: date || getTodayISO(),
      assetId: linkedAssetId || '',
      item: trimmedItem,
      vendor: trimmedVendor,
      quantity: qty,
      unitCost: cost,
      notes: toUpperClean(notes),
    };

    if (editingPurchase && onUpdatePurchase) {
      onUpdatePurchase(editingPurchase.id, payload);
    } else {
      onAddPurchase(payload);
    }
    closeAnyModal();
  };

  const inputClass =
    'w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] transition-colors';

  return (
    <div className="space-y-5">
      {/* Summary Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Procurement &amp; Purchases
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track vendor invoices, quantities, and equipment expenditure.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs sm:text-sm">
          <div className="text-slate-500 tabular-nums">
            Orders:{' '}
            <span className="font-bold text-slate-900">{purchases.length}</span>
          </div>
          <div className="h-4 w-px bg-slate-200" />
          <div className="text-slate-500 tabular-nums">
            Total Spend:{' '}
            <span className="font-bold text-slate-900">
              {formatINR(totalSpend)}
            </span>
          </div>
        </div>
      </div>

      {/* Purchases Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5">Date</th>
                <th className="py-3.5 px-4">Item</th>
                <th className="py-3.5 px-4">Vendor</th>
                <th className="py-3.5 px-4 text-center">Qty</th>
                <th className="py-3.5 px-4 text-right">Unit Cost</th>
                <th className="py-3.5 px-4 text-right">Total</th>
                <th className="py-3.5 px-4">Invoice / Notes</th>
                <th className="py-3.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 px-5 text-center">
                    <div className="w-12 h-12 mx-auto rounded-full bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5] flex items-center justify-center mb-3">
                      <ShoppingCart className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      No purchases recorded
                    </p>
                    <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                      Add your first procurement record to monitor vendor bills and asset budgets.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenModal}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs font-semibold shadow-sm shadow-orange-500/20 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Add purchase</span>
                    </button>
                  </td>
                </tr>
              ) : (
                purchases.map((p) => {
                  const rowTotal =
                    (Number(p.quantity) || 0) * (Number(p.unitCost) || 0);
                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-5 text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(p.date)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {toUpperClean(p.item)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {toUpperClean(p.vendor)}
                      </td>
                      <td className="py-3.5 px-4 text-center font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {p.quantity}
                      </td>
                      <td className="py-3.5 px-4 text-right text-slate-700 tabular-nums whitespace-nowrap">
                        {formatINR(p.unitCost)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatINR(rowTotal)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-[220px] truncate">
                        {toUpperClean(p.notes) || (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {onUpdatePurchase && (
                            <button
                              type="button"
                              onClick={() => setEditingPurchase(p)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                              title="Edit purchase"
                              aria-label="Edit purchase"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeletePurchase && (
                            <button
                              type="button"
                              onClick={() => setPurchaseToDelete(p)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete purchase"
                              aria-label="Delete purchase"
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

      {/* Add / Edit Purchase Modal */}
      <Modal
        isOpen={modalVisible}
        onClose={closeAnyModal}
        title={editingPurchase ? 'Edit Purchase' : 'Add Purchase'}
        subtitle={
          editingPurchase
            ? 'Update vendor invoice details or quantities.'
            : 'Record an equipment order or vendor invoice.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {!editingPurchase && (
            <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Saving a purchase automatically adds stock to{' '}
                <strong>Master Inventory</strong> and generates new{' '}
                <strong>AVAILABLE</strong> unique Unit IDs ready for assignment.
              </span>
            </div>
          )}

          {!editingPurchase && masterAssets.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Link to Existing Asset (MA-XX)
              </label>
              <select
                value={linkedAssetId}
                onChange={(e) => {
                  const code = e.target.value;
                  setLinkedAssetId(code);
                  const found = masterAssets.find(
                    (m) => toUpperClean(m.assetId || m.id) === code
                  );
                  if (found) {
                    setItem(toUpperClean(found.name));
                    if (!unitCost && Number(found.unitAmount) > 0) {
                      setUnitCost(String(found.unitAmount));
                    }
                  }
                }}
                className={inputClass}
              >
                <option value="">
                  Auto-match by item name (or create new MA-XX)
                </option>
                {masterAssets.map((m) => {
                  const code = toUpperClean(m.assetId || m.id);
                  return (
                    <option key={code} value={code}>
                      {code} · {toUpperClean(m.name)}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Vendor <span className="text-[#FF6B00]">*</span>
              </label>
              <input
                type="text"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="e.g. Croma Business / Amazon"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Item <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="text"
              value={item}
              onChange={(e) => setItem(e.target.value)}
              placeholder="e.g. Dell 24-inch IPS Monitor"
              className={inputClass}
              autoFocus
            />
          </div>

          {!editingPurchase && (
            <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Saving a purchase automatically adds stock to{' '}
                <strong>Master Inventory</strong> and generates new{' '}
                <strong>AVAILABLE</strong> unique Unit IDs ready for assignment.
              </span>
            </div>
          )}

          {!editingPurchase && masterAssets.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Link to Existing Asset (MA-XX)
              </label>
              <select
                value={linkedAssetId}
                onChange={(e) => {
                  const code = e.target.value;
                  setLinkedAssetId(code);
                  const found = masterAssets.find(
                    (m) => toUpperClean(m.assetId || m.id) === code
                  );
                  if (found) {
                    setItem(toUpperClean(found.name));
                    if (!unitCost && Number(found.unitAmount) > 0) {
                      setUnitCost(String(found.unitAmount));
                    }
                  }
                }}
                className={inputClass}
              >
                <option value="">
                  Auto-match by item name (or create new MA-XX)
                </option>
                {masterAssets.map((m) => {
                  const code = toUpperClean(m.assetId || m.id);
                  return (
                    <option key={code} value={code}>
                      {code} · {toUpperClean(m.name)}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Quantity <span className="text-[#FF6B00]">*</span>
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Unit Cost (₹) <span className="text-[#FF6B00]">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                placeholder="e.g. 14500"
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-between">
            <span className="text-xs font-semibold text-[#9A3412]">
              Total Purchase Amount
            </span>
            <span className="text-sm font-extrabold text-[#C2410C] tabular-nums">
              {formatINR(previewTotal)}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Invoice / Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. INV-2026-084 · GST invoice attached"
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
              {editingPurchase ? 'Update Purchase' : 'Save Purchase'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Purchase Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(purchaseToDelete)}
        onClose={() => setPurchaseToDelete(null)}
        onConfirm={() => {
          if (purchaseToDelete && onDeletePurchase) {
            onDeletePurchase(purchaseToDelete.id);
          }
        }}
        title="Delete Purchase"
        message={
          purchaseToDelete
            ? `Are you sure you want to delete the purchase record for "${purchaseToDelete.item}" (${purchaseToDelete.vendor})?`
            : ''
        }
        confirmLabel="Delete Purchase"
      />
    </div>
  );
}
