import { createContext, useContext } from 'react';

const ZERO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

// Se alimenta desde App.js con react-native-safe-area-context para que los
// modales fuera de SafeAreaView y los tests SSR en Node funcionen sin fallos.
export const SafeInsetsContext = createContext(ZERO_INSETS);

export function useSafeInsets() {
  return useContext(SafeInsetsContext) || ZERO_INSETS;
}
