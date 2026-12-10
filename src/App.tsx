/**
 * @fileoverview Root MedSupply AI application shell implementing Material Design 3 layout,
 * WCAG 2.1 AA semantic landmarks, compact sticky mobile top bar, focus-trapped slide-out
 * navigation drawer, and all 6 interactive clinical supply-chain views.
 */

import { useCallback, useRef, useState } from 'react';
import { DashboardView } from './components/DashboardView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { InventoryView } from './components/InventoryView.tsx';
import { MobileDrawer } from './components/MobileDrawer.tsx';
import { NAV_ITEMS, type NavTabId } from './components/navItems.ts';
import { PredictionsView } from './components/PredictionsView.tsx';
import { ProcurementView } from './components/ProcurementView.tsx';
import { RedistributionView } from './components/RedistributionView.tsx';
import { SidebarNav } from './components/SidebarNav.tsx';
import { SimulatorView } from './components/SimulatorView.tsx';
import { TopHeader } from './components/TopHeader.tsx';
import { useSupplyChainApp } from './hooks/useSupplyChainApp.ts';
import { isFirestoreConfigured } from './lib/firebase.ts';
import type {
  DashboardSummary,
  DecisionIntelligenceResponse,
} from './types/supplyChain.ts';

export type { NavTabId };

export interface AppProps {
  /** Optional initial summary injected during automated accessibility/unit testing. */
  initialSummary?: DashboardSummary;
  /** Optional initial AI decision briefing injected during testing. */
  initialBriefing?: DecisionIntelligenceResponse;
}

export default function App({ initialSummary, initialBriefing }: AppProps = {}) {
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  const app = useSupplyChainApp({ initialSummary, initialBriefing });

  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
    window.requestAnimationFrame(() => {
      menuButtonRef.current?.focus();
    });
  }, []);

  const handleSelectTab = useCallback(
    (tabId: NavTabId) => {
      const target = NAV_ITEMS.find((item) => item.id === tabId);
      setActiveTab(tabId);
      setMobileMenuOpen(false);
      if (target) {
        app.announce(`Navigated to ${target.label}.`);
      }
    },
    [app],
  );

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-[#F8FAFC] text-[#0F172A]">
        <a href="#main-content" className="skip-to-main">
          Skip to main content
        </a>

        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {app.politeStatus}
        </div>

        <MobileDrawer
          open={mobileMenuOpen}
          activeTab={activeTab}
          isFirestoreConfigured={isFirestoreConfigured}
          firebaseUser={app.firebaseUser}
          onClose={closeMobileMenu}
          onSelectTab={handleSelectTab}
          onSignIn={app.handleSignIn}
          onSignOut={app.handleSignOut}
        />

        <div
          aria-hidden={mobileMenuOpen || undefined}
          className="flex flex-1 flex-col lg:flex-row"
        >
          <SidebarNav activeTab={activeTab} onSelectTab={handleSelectTab} />

          <div className="flex min-w-0 flex-1 flex-col">
            <TopHeader
              activeLabel={activeNavMeta.label}
              mobileMenuOpen={mobileMenuOpen}
              menuButtonRef={menuButtonRef}
              isFirestoreConfigured={isFirestoreConfigured}
              firebaseUser={app.firebaseUser}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
              onSignIn={app.handleSignIn}
              onSignOut={app.handleSignOut}
            />

            <main
              id="main-content"
              tabIndex={-1}
              className="mx-auto w-full min-w-0 max-w-[1280px] flex-1 px-4 py-4 focus:outline-none sm:px-6 sm:py-6"
            >
              {app.alertMessage && (
                <div
                  role="alert"
                  className={`mb-4 flex items-start justify-between gap-2 rounded-lg border px-3.5 py-3 text-sm sm:mb-5 sm:px-4 ${
                    app.alertMessage.type === 'error'
                      ? 'border-[#F2B8B5] bg-[#FCE8E6] text-[#8C1D18]'
                      : 'border-[#A8DAB5] bg-[#E6F4EA] text-[#0F5123]'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className="material-symbols-outlined shrink-0 text-[20px]"
                      aria-hidden="true"
                    >
                      {app.alertMessage.type === 'error' ? 'error' : 'check_circle'}
                    </span>
                    <span className="break-words">{app.alertMessage.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => app.setAlertMessage(null)}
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

              {app.loading || !app.summary ? (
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
                      summary={app.summary}
                      briefing={app.briefing}
                      briefingLoading={app.briefingLoading}
                      onRefreshBriefing={app.loadBriefing}
                      onNavigate={handleSelectTab}
                    />
                  )}
                  {activeTab === 'inventory' && (
                    <InventoryView
                      summary={app.summary}
                      busy={app.busy}
                      onUpdateStock={app.handleUpdateStock}
                      onAnnounce={app.announce}
                    />
                  )}
                  {activeTab === 'predictions' && <PredictionsView summary={app.summary} />}
                  {activeTab === 'redistribution' && (
                    <RedistributionView
                      summary={app.summary}
                      userRole={app.userRole}
                      actorName={app.actorName}
                      busy={app.busy}
                      onChangeRole={app.setUserRole}
                      onChangeActorName={app.setActorName}
                      onReviewTransfer={app.handleReviewTransfer}
                    />
                  )}
                  {activeTab === 'procurement' && <ProcurementView summary={app.summary} />}
                  {activeTab === 'simulator' && (
                    <SimulatorView
                      summary={app.summary}
                      busy={app.busy}
                      onApplyDemandMultiplier={app.handleApplyDemandMultiplier}
                      onUpdateStock={app.handleUpdateStock}
                      onResetSimulation={app.handleResetSimulation}
                    />
                  )}
                </>
              )}
            </main>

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
