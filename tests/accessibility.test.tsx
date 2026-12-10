/**
 * @fileoverview WCAG 2.1 AA Accessibility test suite using React Testing Library.
 * Verifies semantic landmarks, skip link, single <h1>, explicit form labels & aria-describedby,
 * accessible table captions/headers, chart View Data Table toggle, and mobile drawer focus trap.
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

    const skipLink = screen.getByRole('link', { name: /skip to main content/i });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    expect(container.querySelector('header')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /primary navigation/i })).toBeInTheDocument();
    expect(container.querySelector('main#main-content')).toBeInTheDocument();
    expect(container.querySelector('footer')).toBeInTheDocument();

    const h1s = container.querySelectorAll('h1');
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent(/regional medicine supply dashboard/i);

    const focusInput = screen.getByLabelText(/optional focus filter/i);
    expect(focusInput).toHaveAttribute('aria-describedby', 'ai-focus-help');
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

  it('associates explicit labels and aria-describedby hints across Inventory, Redistribution, and Simulator views', async () => {
    const user = userEvent.setup();
    renderSeededApp();

    await user.click(screen.getByRole('button', { name: /^inventory$/i }));
    expect(screen.getByLabelText(/search medicine or facility/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^facility$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/risk tier/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^redistribution$/i }));
    const roleSelect = screen.getByLabelText(/active operator role/i);
    expect(roleSelect).toHaveAttribute('aria-describedby', 'operator-role-help');

    await user.click(screen.getByRole('button', { name: /what-if simulator/i }));
    const slider = screen.getByLabelText(/demand surge multiplier/i);
    const stockUnits = screen.getByLabelText(/simulated total on-hand units/i);
    expect(slider).toHaveAttribute('aria-describedby', 'demand-surge-help');
    expect(stockUnits).toHaveAttribute('aria-describedby', 'stock-override-help');
    expect(screen.getByRole('button', { name: /reset simulation/i })).toBeInTheDocument();
  });

  it('traps keyboard focus inside the accessible mobile drawer and hides background workspace while open', async () => {
    const user = userEvent.setup();
    const { container } = renderSeededApp();

    const menuTrigger = screen.getByRole('button', { name: /open navigation menu/i });
    expect(menuTrigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(menuTrigger);
    expect(menuTrigger).toHaveAttribute('aria-expanded', 'true');

    const drawer = screen.getByRole('dialog', { name: /mobile navigation menu/i });
    expect(drawer).toBeInTheDocument();
    expect(drawer).toHaveAttribute('aria-modal', 'true');

    // Background workspace is aria-hidden while modal drawer is open
    const hiddenShell = container.querySelector('[aria-hidden="true"] main#main-content');
    expect(hiddenShell).toBeInTheDocument();

    // Initial focus lands on Close button and Shift+Tab cycles inside the drawer
    const closeBtn = screen.getByRole('button', { name: /close navigation menu/i });
    expect(document.activeElement).toBe(closeBtn);
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(drawer.contains(document.activeElement)).toBe(true);

    // Escape dismisses drawer cleanly
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /mobile navigation menu/i })).not.toBeInTheDocument();
    expect(menuTrigger).toHaveAttribute('aria-expanded', 'false');

    // Selecting a destination in the mobile drawer navigates and closes the drawer
    await user.click(menuTrigger);
    const mobileNav = screen.getByRole('navigation', { name: /mobile navigation/i });
    const drawerProcurementBtn = screen
      .getAllByRole('button', { name: /^procurement$/i })
      .find((btn) => mobileNav.contains(btn));
    expect(drawerProcurementBtn).toBeDefined();
    if (drawerProcurementBtn) {
      await user.click(drawerProcurementBtn);
    }
    expect(screen.queryByRole('dialog', { name: /mobile navigation menu/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /intelligent procurement planning/i,
    );
  });
});
