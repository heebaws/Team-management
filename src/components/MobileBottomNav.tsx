import React from 'react';

export interface MobileNavAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  active: boolean;
  primary?: boolean;
  onClick: () => void;
}

interface MobileBottomNavProps {
  items: MobileNavAction[];
}

export function MobileBottomNav({ items }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile quick navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white border-t border-slate-200 px-2 grid grid-cols-5 items-center"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          className={`h-11 px-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
            item.primary
              ? 'bg-emerald-700 text-white'
              : item.active
              ? 'text-emerald-700 bg-emerald-50 font-semibold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {item.icon}
          <span className="leading-none truncate max-w-full">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
