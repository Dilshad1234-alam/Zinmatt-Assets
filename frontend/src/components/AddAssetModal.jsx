import React, { useEffect, useState } from 'react';
import Modal from './Modal';
import {
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  getTodayISO,
} from '../data/seedData';
import { suggestAssetId, toUpperClean } from '../utils/formatters';

export default function AddAssetModal({
  isOpen,
  onClose,
  onAddAsset,
  employees,
  existingAssets,
}) {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState('Laptop');
  const [id, setId] = useState('');
  const [idTouched, setIdTouched] = useState(false);
  const [serialNumber, setSerialNumber] = useState('');
  const [cost, setCost] = useState('');
  const [status, setStatus] = useState('Available');
  const [assignedTo, setAssignedTo] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName('');
      setSubtitle('');
      setCategory('Laptop');
      setId(suggestAssetId('Laptop', existingAssets));
      setIdTouched(false);
      setSerialNumber('');
      setCost('');
      setStatus('Available');
      setAssignedTo('');
      setError('');
    }
  }, [isOpen, existingAssets]);

  const handleCategoryChange = (nextCategory) => {
    setCategory(nextCategory);
    if (!idTouched) {
      setId(suggestAssetId(nextCategory, existingAssets));
    }
  };

  const handleStatusChange = (nextStatus) => {
    setStatus(nextStatus);
    if (nextStatus !== 'Assigned') {
      setAssignedTo('');
    } else if (!assignedTo && employees.length > 0) {
      setAssignedTo(employees[0].name);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedId = id.trim().toUpperCase();
    const trimmedSerial = serialNumber.trim();
    const numericCost = Number(cost);

    if (!trimmedName) {
      setError('Please enter an asset name.');
      return;
    }
    if (!trimmedId) {
      setError('Please enter an asset ID.');
      return;
    }
    if (existingAssets.some((a) => a.id.toUpperCase() === trimmedId)) {
      setError(`Asset ID "${trimmedId}" already exists.`);
      return;
    }
    if (!trimmedSerial) {
      setError('Please enter a serial number.');
      return;
    }
    if (Number.isNaN(numericCost) || numericCost < 0) {
      setError('Please enter a valid purchase cost.');
      return;
    }
    if (status === 'Assigned' && !assignedTo) {
      setError('Please select an employee for an assigned asset.');
      return;
    }

    onAddAsset({
      id: toUpperClean(trimmedId),
      name: toUpperClean(trimmedName),
      subtitle: toUpperClean(subtitle),
      category: toUpperClean(category),
      serialNumber: toUpperClean(trimmedSerial),
      assignedTo: status === 'Assigned' ? toUpperClean(assignedTo) : null,
      cost: numericCost,
      status,
      createdAt: getTodayISO(),
    });
    onClose();
  };

  const inputClass =
    'w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/25 focus:border-[#FF6B00] transition-colors';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add New Asset"
      subtitle="Register office hardware into AssetDesk inventory."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Asset Name <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. MacBook Air M3"
              className={inputClass}
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Subtitle / Note
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="e.g. Company laptop"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className={inputClass}
            >
              {ASSET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Asset ID <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="text"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setIdTouched(true);
              }}
              placeholder="LAP-002"
              className={`${inputClass} font-mono uppercase`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Serial Number <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="e.g. HP-9842"
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Purchase Cost (₹) <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="e.g. 52000"
              className={`${inputClass} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className={inputClass}
            >
              {ASSET_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Assigned To
            </label>
            <select
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              disabled={status !== 'Assigned'}
              className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-400`}
            >
              <option value="">
                {status === 'Assigned' ? 'Select employee...' : 'Unassigned'}
              </option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.name}>
                  {emp.name} ({emp.id})
                </option>
              ))}
            </select>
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
            Save Asset
          </button>
        </div>
      </form>
    </Modal>
  );
}
