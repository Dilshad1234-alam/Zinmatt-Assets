import React from 'react';
import { ArrowUpRight } from 'lucide-react';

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
  onClick,
  actionHint = 'Inspect',
}) {
  const styles = TONE_MAP[tone] || TONE_MAP.orange;
  const isInteractive = typeof onClick === 'function';

  const handleKeyDown = (e) => {
    if (!isInteractive) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick(e);
    }
  };

  return (
    <div
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onClick={isInteractive ? onClick : undefined}
      onKeyDown={isInteractive ? handleKeyDown : undefined}
      aria-label={isInteractive ? `${label}: ${value} — ${actionHint}` : undefined}
      className={`group bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all ${
        isInteractive
          ? 'cursor-pointer hover:border-[#FF6B00]/50 hover:shadow-[0_6px_16px_rgba(255,107,0,0.08)] hover:-translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]/40 focus-visible:border-[#FF6B00]'
          : 'hover:border-slate-300/90'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-slate-700 transition-colors">
            {label}
          </p>
          <p
            className={`mt-2.5 text-2xl sm:text-[28px] font-extrabold tracking-tight tabular-nums leading-none ${styles.accent}`}
          >
            {value}
          </p>
        </div>
        {Icon && (
          <div
            className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center transition-transform ${
              isInteractive ? 'group-hover:scale-105' : ''
            } ${styles.iconWrap}`}
          >
            <Icon className="w-5 h-5" strokeWidth={2} />
          </div>
        )}
      </div>

      {(subtext || isInteractive) && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <p className="text-xs text-slate-500 font-medium truncate">
            {subtext || ''}
          </p>
          {isInteractive && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#EA580C] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0">
              <span>{actionHint}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
