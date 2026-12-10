/**
 * @fileoverview Desktop persistent sidebar navigation landmark (>= 1024px).
 */

import { NAV_ITEMS, type NavTabId } from './navItems.ts';

interface SidebarNavProps {
  activeTab: NavTabId;
  onSelectTab: (tabId: NavTabId) => void;
}

export function SidebarNav({ activeTab, onSelectTab }: SidebarNavProps) {
  return (
    <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#CBD5E1] lg:bg-white">
      <div className="flex h-16 items-center gap-2.5 border-b border-[#E2E8F0] px-5">
        <span
          className="material-symbols-outlined text-2xl text-[#0B57D0]"
          aria-hidden="true"
        >
          medical_services
        </span>
        <span className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
          MedSupply AI
        </span>
      </div>

      <nav aria-label="Primary navigation" className="p-3">
        <ul className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#D3E3FD] text-[#041E49]'
                      : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-[20px]"
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
