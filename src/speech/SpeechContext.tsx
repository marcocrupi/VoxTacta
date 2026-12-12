/**
 * Provides the speech controller that the composition root created
 * (docs/ARCHITECTURE.md#state-ownership) and reads its playback state with
 * useSyncExternalStore.
 *
 * @format
 */

import { createContext, useContext, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { SpeechController, SpeechSnapshot } from './speechController';

const SpeechContext = createContext<SpeechController | null>(null);

type SpeechProviderProps = {
  controller: SpeechController;
  children: ReactNode;
};

export function SpeechProvider({ controller, children }: SpeechProviderProps) {
  return (
    <SpeechContext.Provider value={controller}>
      {children}
    </SpeechContext.Provider>
  );
}

export function useSpeechController(): SpeechController {
  const controller = useContext(SpeechContext);
  if (!controller) {
    throw new Error('useSpeechController needs a SpeechProvider above it');
  }
  return controller;
}

export function useSpeechSnapshot(): SpeechSnapshot {
  const controller = useSpeechController();
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot);
}
