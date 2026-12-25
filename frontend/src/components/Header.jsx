import React, { useMemo } from 'react';
import { Calendar, Menu, Plus } from 'lucide-react';
import { getTodayISO } from '../data/seedData';
import { formatDisplayDate } from '../utils/formatters';

export default function Header({
  title,
  onOpenMobileMenu,
  ctaLabel,
  onCtaClick,
}) {
  const todayLabel = useMemo(() => formatDisplayDate(getTodayISO()), []);

  return (
    <header className="sticky top-0 z-20 h-[72px] bg-white/95 backdrop-blur-sm border-b border-[#E5E7EB]">
      <div className="h-full w-full px-4 sm:px-6 flex items-center justify-between gap-3">
        {/* Left: Hamburger + Page Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
            {title}
          </h1>
        </div>

        {/* Right: Live Date pill + AD avatar + Primary Orange CTA */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-[#E5E7EB] text-xs font-semibold text-slate-600 tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-[#FF6B00]" />
            <span>{todayLabel}</span>
          </div>

          <div
            className="hidden sm:flex w-8 h-8 rounded-full bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] items-center justify-center text-xs font-bold shrink-0"
            title="Admin (Administrator)"
          >
            AD
          </div>

          {ctaLabel && onCtaClick && (
            <button
              type="button"
              onClick={onCtaClick}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#EA580C] active:bg-[#C2410C] text-white text-xs sm:text-sm font-semibold shadow-sm shadow-orange-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{ctaLabel}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
