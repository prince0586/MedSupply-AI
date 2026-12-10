/**
 * @fileoverview WCAG 2.1 AA accessible slide-out mobile navigation drawer (< 1024px)
 * with keyboard focus trap (Tab/Shift+Tab cycling), Escape dismissal, and 44px touch targets.
 */

import type { User } from 'firebase/auth';
import { useRef } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap.ts';
import { NAV_ITEMS, type NavTabId } from './navItems.ts';

interface MobileDrawerProps {
  open: boolean;
  activeTab: NavTabId;
  isFirestoreConfigured: boolean;
  firebaseUser: User | null;
  onClose: () => void;
  onSelectTab: (tabId: NavTabId) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function MobileDrawer({
  open,
  activeTab,
  isFirestoreConfigured,
  firebaseUser,
  onClose,
  onSelectTab,
  onSignIn,
  onSignOut,
}: MobileDrawerProps) {
  const drawerPanelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useFocusTrap({
    active: open,
    containerRef: drawerPanelRef,
    initialFocusRef: closeButtonRef,
    onEscape: onClose,
  });

  if (!open) return null;

  return (
    <div
      id="mobile-nav-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation menu"
      className="fixed inset-0 z-50 flex lg:hidden"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/50 transition-opacity"
      />
      <div
        ref={drawerPanelRef}
        className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl"
      >
        <div className="flex h-14 items-center justify-between border-b border-[#E2E8F0] px-4">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-2xl text-[#0B57D0]"
              aria-hidden="true"
            >
              medical_services
            </span>
            <span className="text-base font-bold tracking-tight text-[#0F172A]">
              MedSupply AI
            </span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#334155] hover:bg-[#F1F5F9]"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto p-3">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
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

        {isFirestoreConfigured && (
          <div className="border-t border-[#E2E8F0] p-3">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void onSignOut();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <span
                  className="material-symbols-outlined text-[18px] text-[#146C2E]"
                  aria-hidden="true"
                >
                  cloud_done
                </span>
                <span className="truncate">
                  {firebaseUser.displayName ?? 'Operator'} · Sign Out
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void onSignIn();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0B57D0] px-3 py-2 text-xs font-medium text-white hover:bg-[#0842A0]"
              >
                <span
                  className="material-symbols-outlined text-[18px]"
                  aria-hidden="true"
                >
                  cloud_sync
                </span>
                <span>Sign In for Cloud Sync</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
