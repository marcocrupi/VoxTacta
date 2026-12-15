/**
 * Provides the library store that the composition root created
 * (docs/ARCHITECTURE.md#state-ownership) and reads its snapshot with
 * useSyncExternalStore. Screens submit changes to the store as commands and
 * never keep their own copy of the durable document.
 *
 * @format
 */

import {
  createContext,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { LibrarySnapshot, LibraryStore } from './libraryStore';

const LibraryContext = createContext<LibraryStore | null>(null);

type LibraryProviderProps = {
  store: LibraryStore;
  children: ReactNode;
};

export function LibraryProvider({ store, children }: LibraryProviderProps) {
  return (
    <LibraryContext.Provider value={store}>{children}</LibraryContext.Provider>
  );
}

export function useLibraryStore(): LibraryStore {
  const store = useContext(LibraryContext);
  if (!store) {
    throw new Error('useLibraryStore needs a LibraryProvider above it');
  }
  return store;
}

export function useLibrarySnapshot(): LibrarySnapshot {
  const store = useLibraryStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
