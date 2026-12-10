/**
 * @fileoverview Shared primary navigation metadata for desktop sidebar, mobile drawer, and top header.
 */

export type NavTabId =
  | 'dashboard'
  | 'inventory'
  | 'predictions'
  | 'redistribution'
  | 'procurement'
  | 'simulator';

export interface NavItem {
  id: NavTabId;
  label: string;
  icon: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'inventory', label: 'Inventory', icon: 'inventory_2' },
  { id: 'predictions', label: 'Predictions', icon: 'trending_down' },
  { id: 'redistribution', label: 'Redistribution', icon: 'local_shipping' },
  { id: 'procurement', label: 'Procurement', icon: 'shopping_cart' },
  { id: 'simulator', label: 'What-If Simulator', icon: 'tune' },
];
