import React, { useEffect, useState } from 'react';
import Modal from './Modal';
import {
  createEmptyEmployeeAssets,
  normalizeEmployee,
} from '../data/employeeAllotmentsData';
import { suggestEmployeeId, toUpperClean } from '../utils/formatters';

export default function AddEmployeeModal({
  isOpen,
  onClose,
  onAddEmployee,
  existingEmployees,
}) {
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('Active');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName('');
      setId(suggestEmployeeId(existingEmployees));
      setPhone('');
      setDepartment('');
      setStatus('Active');
      setError('');
    }
  }, [isOpen, existingEmployees]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedName = toUpperClean(name);
    const trimmedId = toUpperClean(id).replace(/\s+/g, '');
    const trimmedPhone = phone.trim();
    const trimmedDepartment = toUpperClean(department);

    if (!trimmedName) {
      setError('Please enter the employee name.');
      return;
    }
    if (!trimmedId) {
      setError('Please enter an employee ID.');
      return;
    }
    if (!/^[A-Z0-9_-]{2,24}$/.test(trimmedId)) {
      setError('Employee ID may only contain letters, numbers, hyphens, or underscores.');
      return;
    }
    if (
      existingEmployees.some(
        (emp) => String(emp.id || '').trim().toUpperCase() === trimmedId
      )
    ) {
      setError(`Employee ID "${trimmedId}" already exists.`);
      return;
    }

    onAddEmployee(
      normalizeEmployee({
        id: trimmedId,
        name: trimmedName,
        phone: trimmedPhone,
        department: trimmedDepartment,
        status,
        assets: createEmptyEmployeeAssets(),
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
      title="Add Employee"
      subtitle="Add a team member to allot office devices and accessories."
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Full Name / Tag <span className="text-[#FF6B00]">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            placeholder="e.g. Neha Sharma (Sales)"
            className={inputClass}
            autoFocus
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Employee ID <span className="text-[#FF6B00]">*</span>
            </label>
            <input
              type="text"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                if (error) setError('');
              }}
              placeholder="EMP-054"
              className={`${inputClass} font-mono uppercase`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Phone Number
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 9876543210"
              className={`${inputClass} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Department
            </label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. Sales, Video Editor, Tech"
              className={inputClass}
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
              <option value="Active">Active</option>
              <option value="Stock">Stock</option>
              <option value="Flagged/Damage">Flagged/Damage</option>
              <option value="Inactive">Inactive</option>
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
            Save Employee
          </button>
        </div>
      </form>
    </Modal>
  );
}
