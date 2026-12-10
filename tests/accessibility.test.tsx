/**
 * @fileoverview WCAG 2.1 AA Accessibility test suite using React Testing Library.
 * Verifies semantic landmarks, skip link, single <h1>, explicit form labels,
 * accessible table captions/headers, and chart View Data Table toggle.
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../src/App.tsx';
import { SupplyChainStore } from '../src/server/store.ts';
import { buildDeterministicBriefing } from '../src/services/decisionIntelligenceService.ts';

function renderSeededApp() {
  const store = new SupplyChainStore();
  const summary = store.getDashboardSummary();
  const briefing = buildDeterministicBriefing(summary, 'test-hash');
  return render(<App initialSummary={summary} initialBriefing={briefing} />);
}

describe('WCAG 2.1 AA Accessibility Compliance', () => {
  it('renders required semantic landmarks, Skip to main content link, and a single <h1>', () => {
    const { container } = renderSeededApp();

    // Skip link targeting #main-content
    const skipLink = screen.getByRole('link', { name: /skip to main content/i });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    // Semantic landmarks
    expect(container.querySelector('header')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /primary navigation/i })).toBeInTheDocument();
    const main = container.querySelector('main#main-content');
    expect(main).toBeInTheDocument();
    expect(container.querySelector('footer')).toBeInTheDocument();

    // Single <h1>
    const h1s = container.querySelectorAll('h1');
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent(/regional medicine supply dashboard/i);
  });

  it('toggles accessible View Data Table for the 14-day depletion chart with caption and scope="col"', async () => {
    const user = userEvent.setup();
    renderSeededApp();

    const toggleBtn = screen.getByRole('button', { name: /view data table/i });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggleBtn);
    expect(screen.getByRole('button', { name: /view chart/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const caption = screen.getByText(/14-day projected inventory depletion curve/i);
    expect(caption.tagName).toBe('CAPTION');
    const colHeaders = screen.getAllByRole('columnheader');
    expect(colHeaders.some((th) => th.getAttribute('scope') === 'col')).toBe(true);
  });

  it('associates explicit labels with interactive controls across Inventory and Simulator views', async () => {
    const user = userEvent.setup();
    renderSeededApp();

    // Navigate to Inventory
    await user.click(screen.getByRole('button', { name: /^inventory$/i }));
    expect(screen.getByLabelText(/search medicine or facility/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^facility$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/risk tier/i)).toBeInTheDocument();

    // Navigate to What-If Simulator
    await user.click(screen.getByRole('button', { name: /what-if simulator/i }));
    expect(screen.getByLabelText(/demand surge multiplier/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/simulated total on-hand units/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reset simulation/i })).toBeInTheDocument();
  });

  it('opens and closes the accessible mobile slide-out navigation drawer with keyboard Escape and navigation', async () => {
    const user = userEvent.setup();
    renderSeededApp();

    const menuTrigger = screen.getByRole('button', { name: /open navigation menu/i });
    expect(menuTrigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(menuTrigger);
    expect(menuTrigger).toHaveAttribute('aria-expanded', 'true');
    const drawer = screen.getByRole('dialog', { name: /mobile navigation menu/i });
    expect(drawer).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /mobile navigation menu/i })).not.toBeInTheDocument();
    expect(menuTrigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(menuTrigger);
    const mobileNav = screen.getByRole('navigation', { name: /mobile navigation/i });
    const procurementButton = mobileNav.querySelector('button:nth-of-type(1)');
    expect(procurementButton).not.toBeNull();
    const drawerProcurementBtn = screen
      .getAllByRole('button', { name: /^procurement$/i })
      .find((btn) => mobileNav.contains(btn));
    expect(drawerProcurementBtn).toBeDefined();
    if (drawerProcurementBtn) {
      await user.click(drawerProcurementBtn);
    }
    expect(screen.queryByRole('dialog', { name: /mobile navigation menu/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/intelligent procurement planning/i);
  });
});
