import { createContext, useContext } from 'react';
export const AccessibilityLocale = createContext<string | undefined>(undefined);
export function useAccessibilityLocale() {
  return useContext(AccessibilityLocale);
}
