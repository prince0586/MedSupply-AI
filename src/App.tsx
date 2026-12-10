/**
 * @fileoverview Root MedSupply AI application implementing Material Design 3 layout,
 * WCAG 2.1 AA semantic landmarks, mobile-first compact sticky top bar with slide-out
 * navigation drawer, keyboard navigation, live region announcements, Firestore sync,
 * and all 6 interactive clinical supply-chain views.
 */

import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DashboardView } from './components/DashboardView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { InventoryView } from './components/InventoryView.tsx';
import { PredictionsView } from './components/PredictionsView.tsx';
import { ProcurementView } from './components/ProcurementView.tsx';
import { RedistributionView } from './components/RedistributionView.tsx';
import { SimulatorView } from './components/SimulatorView.tsx';
import {
  ApiRequestError,
  fetchDashboardSummary,
  fetchDecisionBriefing,
  resetSimulation,
  reviewTransferProposal,
  updateDemandMultiplier,
  updateInventoryUnits,
} from './lib/apiClient.ts';
import {
  auth,
  isFirestoreConfigured,
  persistTransferDecisionToFirestore,
  signInWithGoogleOperator,
  signOutOperator,
  syncSeedSnapshotToFirestore,
} from './lib/firebase.ts';
import type {
  DashboardSummary,
  DecisionIntelligenceResponse,
  UserRole,
} from './types/supplyChain.ts';

export type NavTabId =
  | 'dashboard'
  | 'inventory'
  | 'predictions'
  | 'redistribution'
  | 'procurement'
  | 'simulator';

interface NavItem {
  id: NavTabId;
  label: string;
  icon: string;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'inventory', label: 'Inventory', icon: 'inventory_2' },
  { id: 'predictions', label: 'Predictions', icon: 'trending_down' },
  { id: 'redistribution', label: 'Redistribution', icon: 'local_shipping' },
  { id: 'procurement', label: 'Procurement', icon: 'shopping_cart' },
  { id: 'simulator', label: 'What-If Simulator', icon: 'tune' },
];

export interface AppProps {
  /** Optional initial summary injected during automated accessibility/unit testing. */
  initialSummary?: DashboardSummary;
  /** Optional initial AI decision briefing injected during testing. */
  initialBriefing?: DecisionIntelligenceResponse;
}

export default function App({ initialSummary, initialBriefing }: AppProps = {}) {
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(
    initialSummary ?? null,
  );
  const [briefing, setBriefing] = useState<DecisionIntelligenceResponse | null>(
    initialBriefing ?? null,
  );
  const [loading, setLoading] = useState<boolean>(!initialSummary);
  const [briefingLoading, setBriefingLoading] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [userRole, setUserRole] = useState<UserRole>('pharmacist_admin');
  const [actorName, setActorName] = useState<string>('Dr. Priya Nair');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firestoreSynced, setFirestoreSynced] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [politeStatus, setPoliteStatus] = useState<string>('');

  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);

  const announce = useCallback((message: string) => {
    setPoliteStatus(message);
  }, []);

  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
    window.requestAnimationFrame(() => {
      menuButtonRef.current?.focus();
    });
  }, []);

  // Keyboard Escape handler and focus management for mobile navigation drawer
  useEffect(() => {
    if (!mobileMenuOpen) return;

    drawerCloseRef.current?.focus();
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        closeMobileMenu();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen, closeMobileMenu]);

  const handleSelectTab = useCallback(
    (tabId: NavTabId) => {
      const target = NAV_ITEMS.find((item) => item.id === tabId);
      setActiveTab(tabId);
      setMobileMenuOpen(false);
      if (target) {
        announce(`Navigated to ${target.label}.`);
      }
    },
    [announce],
  );

  const loadBriefing = useCallback(
    async (focusQuery?: string, forceRefresh: boolean = false) => {
      setBriefingLoading(true);
      try {
        const res = await fetchDecisionBriefing(focusQuery, forceRefresh);
        setBriefing(res);
        announce('Decision intelligence briefing updated.');
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Unable to fetch decision briefing.';
        setAlertMessage({ type: 'error', text: msg });
      } finally {
        setBriefingLoading(false);
      }
    },
    [announce],
  );

  // Initial data load from server /api/v1/dashboard
  useEffect(() => {
    if (initialSummary) {
      return;
    }
    let mounted = true;
    setLoading(true);
    void fetchDashboardSummary()
      .then((data) => {
        if (!mounted) return;
        setSummary(data);
        setLoading(false);
        announce(
          `Loaded ${data.kpis.totalMedicinesTracked} tracked medicines across ${data.facilities.length} facilities.`,
        );
        void loadBriefing();
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        setLoading(false);
        setAlertMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Failed to load supply-chain data from server.',
        });
      });

    return () => {
      mounted = false;
    };
  }, [initialSummary, announce, loadBriefing]);

  // Subscribe to Firebase Auth state and perform one-time guarded Firestore seed sync
  useEffect(() => {
    if (!auth || !isFirestoreConfigured) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user?.displayName) {
        setActorName(user.displayName);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!firebaseUser || !summary || firestoreSynced) return;
    void syncSeedSnapshotToFirestore(firebaseUser, summary)
      .then((synced) => {
        if (synced) {
          setFirestoreSynced(true);
          announce('Synced baseline supply inventory to Google Cloud Firestore.');
        }
      })
      .catch(() => {
        // Fallback smoothly to in-memory server state without breaking UX
      });
  }, [firebaseUser, summary, firestoreSynced, announce]);

  const handleSignIn = async (): Promise<void> => {
    try {
      const user = await signInWithGoogleOperator();
      if (user) {
        setAlertMessage({
          type: 'success',
          text: `Signed in as ${user.displayName ?? user.email ?? 'Operator'} — Firestore persistence active.`,
        });
      }
    } catch (err: unknown) {
      setAlertMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Google sign-in was cancelled.',
      });
    }
  };

  const handleSignOut = async (): Promise<void> => {
    await signOutOperator();
    setFirestoreSynced(false);
    setAlertMessage({
      type: 'success',
      text: 'Signed out. Server in-memory fallback remains active.',
    });
  };

  const handleUpdateStock = async (
    recordId: string,
    newTotalUnits: number,
  ): Promise<void> => {
    setBusy(true);
    setAlertMessage(null);
    try {
      const updated = await updateInventoryUnits(
        recordId,
        newTotalUnits,
        userRole,
        actorName,
      );
      setSummary(updated);
      setAlertMessage({
        type: 'success',
        text: `Updated inventory for ${recordId} to ${newTotalUnits} units.`,
      });
      void loadBriefing(undefined, false);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiRequestError
          ? `Validation error (${err.status}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Unable to update stock.';
      setAlertMessage({ type: 'error', text: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDemandMultiplier = async (multiplier: number): Promise<void> => {
    setBusy(true);
    setAlertMessage(null);
    try {
      const updated = await updateDemandMultiplier(multiplier, userRole, actorName);
      setSummary(updated);
      setAlertMessage({
        type: 'success',
        text: `Applied ${multiplier.toFixed(2)}x demand surge multiplier across all facilities.`,
      });
      void loadBriefing(undefined, false);
    } catch (err: unknown) {
      setAlertMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to apply demand surge.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetSimulation = async (): Promise<void> => {
    setBusy(true);
    setAlertMessage(null);
    try {
      const resetData = await resetSimulation(userRole, actorName);
      setSummary(resetData);
      setAlertMessage({
        type: 'success',
        text: 'Simulation reset to exact regional baseline (Facility A Epinephrine: 5 units, 4d cover).',
      });
      void loadBriefing(undefined, true);
    } catch (err: unknown) {
      setAlertMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reset simulation.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewTransfer = async (
    proposalId: string,
    decision: 'Approved' | 'Rejected',
  ): Promise<void> => {
    setBusy(true);
    setAlertMessage(null);
    try {
      const result = await reviewTransferProposal(
        proposalId,
        decision,
        userRole,
        actorName,
      );
      setSummary(result.summary);
      setAlertMessage({
        type: 'success',
        text: `Transfer ${proposalId} marked ${decision} by ${actorName}. Facility inventory and audit trail updated.`,
      });

      const latestAudit = result.summary.auditLogs[0];
      if (firebaseUser && latestAudit) {
        void persistTransferDecisionToFirestore(
          firebaseUser,
          result.proposal,
          latestAudit,
        ).catch(() => {
          // Non-blocking cloud sync fallback
        });
      }

      void loadBriefing(undefined, true);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiRequestError
          ? `Authorization / validation error (${err.status}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Unable to process transfer decision.';
      setAlertMessage({ type: 'error', text: msg });
    } finally {
      setBusy(false);
    }
  };

  const activeNavMeta =
    NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-[#F8FAFC] text-[#0F172A]">
        {/* WCAG 2.1 AA Visible-on-Focus Skip Link */}
        <a href="#main-content" className="skip-to-main">
          Skip to main content
        </a>

        {/* Polite live region for screen-reader announcements */}
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {politeStatus}
        </div>

        <div className="flex flex-1 flex-col lg:flex-row">
          {/* Desktop Persistent Sidebar Navigation (>= 1024px) */}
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
                        onClick={() => handleSelectTab(item.id)}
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

          {/* Mobile Slide-Out Navigation Drawer (< 1024px) */}
          {mobileMenuOpen && (
            <div
              id="mobile-nav-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation menu"
              className="fixed inset-0 z-50 flex lg:hidden"
            >
              <div
                aria-hidden="true"
                onClick={closeMobileMenu}
                className="fixed inset-0 bg-black/50 transition-opacity"
              />
              <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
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
                    ref={drawerCloseRef}
                    type="button"
                    onClick={closeMobileMenu}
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
                            onClick={() => handleSelectTab(item.id)}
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
                          setMobileMenuOpen(false);
                          void handleSignOut();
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
                          setMobileMenuOpen(false);
                          void handleSignIn();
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
          )}

          {/* Main Workspace Column */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Compact Sticky Mobile Top Bar (56px <= 15% cap) + Desktop Breadcrumb Header */}
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#CBD5E1] bg-white px-3 sm:px-6 lg:static lg:h-16">
              <div className="flex min-w-0 items-center gap-2">
                {/* Mobile Hamburger Trigger (44x44px) */}
                <button
                  ref={menuButtonRef}
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  aria-expanded={mobileMenuOpen}
                  aria-controls="mobile-nav-drawer"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] lg:hidden"
                >
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    menu
                  </span>
                </button>

                {/* Mobile Title Lockup */}
                <div className="flex min-w-0 items-center gap-1.5 lg:hidden">
                  <span
                    className="material-symbols-outlined shrink-0 text-[20px] text-[#0B57D0]"
                    aria-hidden="true"
                  >
                    medical_services
                  </span>
                  <span className="truncate text-sm font-bold text-[#0F172A]">
                    MedSupply AI
                  </span>
                  <span aria-hidden="true" className="text-[#94A3B8]">
                    /
                  </span>
                  <span className="truncate text-sm font-medium text-[#0B57D0]">
                    {activeNavMeta.label}
                  </span>
                </div>

                {/* Desktop Contextual Breadcrumb */}
                <div className="hidden min-w-0 items-center gap-2 text-sm text-[#475569] lg:flex">
                  <span className="truncate font-medium text-[#0F172A]">
                    Regional Network
                  </span>
                  <span aria-hidden="true">/</span>
                  <span className="truncate font-medium text-[#0B57D0]">
                    {activeNavMeta.label}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {isFirestoreConfigured &&
                  (firebaseUser ? (
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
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
                      onClick={() => void handleSignIn()}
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

            {/* Primary Main Content Landmark */}
            <main
              id="main-content"
              tabIndex={-1}
              className="mx-auto w-full min-w-0 max-w-[1280px] flex-1 px-4 py-4 focus:outline-none sm:px-6 sm:py-6"
            >
              {/* Action / Error Alert Banner */}
              {alertMessage && (
                <div
                  role="alert"
                  className={`mb-4 flex items-start justify-between gap-2 rounded-lg border px-3.5 py-3 text-sm sm:mb-5 sm:px-4 ${
                    alertMessage.type === 'error'
                      ? 'border-[#F2B8B5] bg-[#FCE8E6] text-[#8C1D18]'
                      : 'border-[#A8DAB5] bg-[#E6F4EA] text-[#0F5123]'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className="material-symbols-outlined shrink-0 text-[20px]"
                      aria-hidden="true"
                    >
                      {alertMessage.type === 'error' ? 'error' : 'check_circle'}
                    </span>
                    <span className="break-words">{alertMessage.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAlertMessage(null)}
                    aria-label="Dismiss notification"
                    className="inline-flex min-h-[44px] min-w-[44px] -my-2 -mr-2 shrink-0 items-center justify-center rounded hover:bg-black/5"
                  >
                    <span
                      className="material-symbols-outlined text-[18px]"
                      aria-hidden="true"
                    >
                      close
                    </span>
                  </button>
                </div>
              )}

              {loading || !summary ? (
                <div
                  className="space-y-4 py-6"
                  aria-busy="true"
                  aria-label="Loading MedSupply AI telemetry"
                >
                  <div className="h-7 w-56 rounded bg-[#E2E8F0] sm:w-72" />
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-28 rounded-xl border border-[#CBD5E1] bg-white p-4"
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {activeTab === 'dashboard' && (
                    <DashboardView
                      summary={summary}
                      briefing={briefing}
                      briefingLoading={briefingLoading}
                      onRefreshBriefing={loadBriefing}
                      onNavigate={handleSelectTab}
                    />
                  )}
                  {activeTab === 'inventory' && (
                    <InventoryView
                      summary={summary}
                      busy={busy}
                      onUpdateStock={handleUpdateStock}
                      onAnnounce={announce}
                    />
                  )}
                  {activeTab === 'predictions' && (
                    <PredictionsView summary={summary} />
                  )}
                  {activeTab === 'redistribution' && (
                    <RedistributionView
                      summary={summary}
                      userRole={userRole}
                      actorName={actorName}
                      busy={busy}
                      onChangeRole={setUserRole}
                      onChangeActorName={setActorName}
                      onReviewTransfer={handleReviewTransfer}
                    />
                  )}
                  {activeTab === 'procurement' && (
                    <ProcurementView summary={summary} />
                  )}
                  {activeTab === 'simulator' && (
                    <SimulatorView
                      summary={summary}
                      busy={busy}
                      onApplyDemandMultiplier={handleApplyDemandMultiplier}
                      onUpdateStock={handleUpdateStock}
                      onResetSimulation={handleResetSimulation}
                    />
                  )}
                </>
              )}
            </main>

            {/* Semantic Footer Landmark */}
            <footer className="border-t border-[#CBD5E1] bg-white px-4 py-4 text-xs text-[#475569] sm:px-6">
              <div className="mx-auto flex max-w-[1280px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  MedSupply AI · Last-Mile Essential Medicine Stockout Prevention
                </span>
                <span>
                  WCAG 2.1 AA Accessible · Google Cloud Run &amp; Firestore Architecture
                </span>
              </div>
            </footer>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  );
}
