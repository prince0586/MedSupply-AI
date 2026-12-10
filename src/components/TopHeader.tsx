/**
 * @fileoverview Compact sticky mobile top bar (56px) and desktop contextual header with Cloud Sync button.
 */

import type { User } from 'firebase/auth';
import type { RefObject } from 'react';

interface TopHeaderProps {
  activeLabel: string;
  mobileMenuOpen: boolean;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  isFirestoreConfigured: boolean;
  firebaseUser: User | null;
  onOpenMobileMenu: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function TopHeader({
  activeLabel,
  mobileMenuOpen,
  menuButtonRef,
  isFirestoreConfigured,
  firebaseUser,
  onOpenMobileMenu,
  onSignIn,
  onSignOut,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#CBD5E1] bg-white px-3 sm:px-6 lg:static lg:h-16">
      <div className="flex min-w-0 items-center gap-2">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-nav-drawer"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] lg:hidden"
        >
          <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
            menu
          </span>
        </button>

        <div className="flex min-w-0 items-center gap-1.5 lg:hidden">
          <span
            className="material-symbols-outlined shrink-0 text-[20px] text-[#0B57D0]"
            aria-hidden="true"
          >
            medical_services
          </span>
          <span className="truncate text-sm font-bold text-[#0F172A]">MedSupply AI</span>
          <span aria-hidden="true" className="text-[#94A3B8]">
            /
          </span>
          <span className="truncate text-sm font-medium text-[#0B57D0]">{activeLabel}</span>
        </div>

        <div className="hidden min-w-0 items-center gap-2 text-sm text-[#475569] lg:flex">
          <span className="truncate font-medium text-[#0F172A]">Regional Network</span>
          <span aria-hidden="true">/</span>
          <span className="truncate font-medium text-[#0B57D0]">{activeLabel}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {isFirestoreConfigured &&
          (firebaseUser ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              aria-label={`Signed in as ${firebaseUser.displayName ?? 'Operator'}. Sign out`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0 sm:px-3.5"
            >
              <span
                className="material-symbols-outlined text-[18px] text-[#146C2E]"
                aria-hidden="true"
              >
                cloud_done
              </span>
              <span className="hidden sm:inline">
                {firebaseUser.displayName ?? 'Operator'} · Sign Out
              </span>
              <span className="sm:hidden">Synced</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0B57D0] px-3 py-2 text-xs font-medium text-white hover:bg-[#0842A0] whitespace-nowrap shrink-0 sm:px-4"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                cloud_sync
              </span>
              <span className="hidden sm:inline">Sign In for Cloud Sync</span>
              <span className="sm:hidden">Sync</span>
            </button>
          ))}
      </div>
    </header>
  );
}
