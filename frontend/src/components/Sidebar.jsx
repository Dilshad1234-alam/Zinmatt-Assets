import React from 'react';
import {
  LayoutDashboard,
  Users,
  Package,
  ArrowLeftRight,
  Wrench,
  ShoppingCart,
  BarChart3,
  X,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'assets', label: 'All Assets', icon: Package },
  { id: 'handover', label: 'Assign & Return', icon: ArrowLeftRight },
  { id: 'maintenance', label: 'Repair & Maintenance', icon: Wrench },
  { id: 'purchases', label: 'Purchases', icon: ShoppingCart },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

export default function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
}) {
  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-200 select-none">
      {/* Top Brand Logo */}
      <div className="flex items-center justify-between px-5 h-[72px] border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-3.5 text-left group cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center p-1.5 shadow-sm group-hover:bg-white/10 transition-colors shrink-0">
            <img
              src="/Zinmatt-icon.png"
              alt="AssetDesk Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <span className="block text-[20px] font-extrabold text-white tracking-tight leading-none">
              AssetDesk
            </span>
            <span className="block text-xs font-medium text-slate-400 mt-1">
              Office Asset CRM
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-4 py-7 flex flex-col gap-4 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-[15.5px] font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#FF6B00] text-white shadow-sm shadow-orange-600/25'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Icon
                className={`w-[21px] h-[21px] shrink-0 ${
                  isActive ? 'text-white' : 'text-slate-400'
                }`}
                strokeWidth={isActive ? 2.25 : 2}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Profile Card */}
      <div className="p-4 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-3.5 px-3.5 py-3 rounded-xl bg-white/[0.05] border border-white/[0.07]">
          <div className="w-10 h-10 rounded-full bg-[#FF6B00]/20 text-[#FF8A33] ring-1 ring-[#FF6B00]/40 flex items-center justify-center text-sm font-bold shrink-0">
            AD
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-white leading-tight truncate">
              Admin
            </p>
            <p className="text-xs text-slate-400 leading-tight truncate mt-0.5">
              Administrator
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-72">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
