import React from 'react';

const TONE_MAP = {
  orange: {
    iconWrap: 'bg-[#FFF7ED] text-[#FF6B00] ring-1 ring-[#FFEDD5]',
    accent: 'text-slate-900',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100',
    accent: 'text-slate-900',
  },
  amber: {
    iconWrap: 'bg-amber-50 text-amber-600 ring-1 ring-amber-100',
    accent: 'text-slate-900',
  },
  blue: {
    iconWrap: 'bg-sky-50 text-sky-600 ring-1 ring-sky-100',
    accent: 'text-slate-900',
  },
  slate: {
    iconWrap: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/70',
    accent: 'text-slate-900',
  },
};

export default function KpiCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'orange',
}) {
  const styles = TONE_MAP[tone] || TONE_MAP.orange;

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300/90 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className={`mt-2.5 text-2xl sm:text-[28px] font-extrabold tracking-tight tabular-nums leading-none ${styles.accent}`}>
            {value}
          </p>
          {subtext && (
            <p className="mt-2 text-xs text-slate-500 font-medium truncate">
              {subtext}
            </p>
          )}
        </div>
        {Icon && (
          <div className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${styles.iconWrap}`}>
            <Icon className="w-5 h-5" strokeWidth={2} />
          </div>
        )}
      </div>
    </div>
  );
}
