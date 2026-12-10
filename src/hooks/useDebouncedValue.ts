/**
 * @fileoverview Generic debounced value hook for smooth live filtering without excessive re-renders.
 */

import { useEffect, useState } from 'react';
import { SEARCH_DEBOUNCE_MS } from '../config/constants.ts';

/**
 * Returns a debounced copy of `value` that updates after `delayMs` of inactivity.
 */
export function useDebouncedValue<T>(value: T, delayMs: number = SEARCH_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
