import React from 'react';

const STATUS_STYLES = {
  Assigned: {
    pill: 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]',
    dot: 'bg-[#FF6B00]',
  },
  ASSIGNED: {
    pill: 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]',
    dot: 'bg-[#FF6B00]',
  },
  Available: {
    pill: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  AVAILABLE: {
    pill: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  Repair: {
    pill: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    dot: 'bg-amber-500',
  },
  REPAIR: {
    pill: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    dot: 'bg-amber-500',
  },
  Damaged: {
    pill: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    dot: 'bg-rose-500',
  },
  DAMAGED: {
    pill: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    dot: 'bg-rose-500',
  },
  Active: {
    pill: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  Inactive: {
    pill: 'bg-slate-100 text-slate-600 border border-slate-200',
    dot: 'bg-slate-400',
  },
  Stock: {
    pill: 'bg-sky-50 text-sky-700 border border-sky-200/80',
    dot: 'bg-sky-500',
  },
  'Flagged/Damage': {
    pill: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    dot: 'bg-rose-500',
  },
  'In Use': {
    pill: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  'Not in Use': {
    pill: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    dot: 'bg-amber-500',
  },
  'In Progress': {
    pill: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    dot: 'bg-amber-500',
  },
  Completed: {
    pill: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  'Assign asset': {
    pill: 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]',
    dot: 'bg-[#FF6B00]',
  },
  'Return asset': {
    pill: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
};

export default function StatusBadge({ status, showDot = true, className = '' }) {
  const style = STATUS_STYLES[status] || {
    pill: 'bg-slate-100 text-slate-700 border border-slate-200',
    dot: 'bg-slate-400',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold leading-none whitespace-nowrap ${style.pill} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />}
      {status}
    </span>
  );
}
