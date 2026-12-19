/**
 * Composition root (docs/ARCHITECTURE.md): creates the speech controller
 * over a Speaker and the library store over LibraryFiles, and provides them
 * to the screens. The default export uses the native adapters (VoxSpeech,
 * VoxStorage); tests render App with the in-memory ones.
 *
 * @format
 */

import { useEffect, useLayoutEffect, useState } from 'react';
import { initialLanguage } from '../preferences';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LibraryProvider } from '../library/LibraryContext';
import type { LibraryFiles } from '../library/LibraryFiles';
import { LibraryStore } from '../library/libraryStore';
import { AdaptiveStore, type AdaptiveFile } from '../library/adaptiveStore';
import {
  createNativeLibraryFiles,
  nativeAdaptiveFile,
  nativeLayoutFile,
  nativeWelcomeFile,
} from '../library/nativeLibraryFiles';
import { createNativeSpeaker } from '../speech/nativeSpeaker';
import type { Speaker } from '../speech/Speaker';
import { SpeechProvider } from '../speech/SpeechContext';
import { SpeechController } from '../speech/speechController';
import { useTheme } from '../ui/theme';
import type { LayoutFile } from './useKeyboardLayout';
import type { WelcomeFile } from './useWelcome';
import { LibraryScreens } from './LibraryScreens';

type AppProps = {
  layoutFile?: LayoutFile | null;
  /** Remembers the dismissed welcome message; none in most tests. */
  welcomeFile?: WelcomeFile | null;
  adaptive?: AdaptiveFile | null;
  deviceLanguage?: string;
  /** Fixed for the lifetime of the app. */
  speaker: Speaker;
  /** Fixed for the lifetime of the app. */
  files: LibraryFiles;
};

export function App({
  speaker,
  files,
  deviceLanguage,
  layoutFile = null,
  welcomeFile = null,
  adaptive = null,
}: AppProps) {
  const language = initialLanguage(deviceLanguage);
  const theme = useTheme();
  const [controller] = useState(() => new SpeechController(speaker));
  const [learning] = useState(() => new AdaptiveStore(adaptive));
  useEffect(() => {
    learning.load();
  }, [learning]);
  const [store] = useState(() => new LibraryStore(files, language));
  // Listens before any user input can reach the screen; detaching cancels
  // the speech in progress.
  useLayoutEffect(() => controller.attach(), [controller]);
  // Loads the library once; a second call does nothing.
  useEffect(() => store.start(), [store]);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={theme.statusBarStyle} />
      <SpeechProvider controller={controller}>
        <LibraryProvider store={store}>
          <LibraryScreens
            layoutFile={layoutFile}
            welcomeFile={welcomeFile}
            learning={learning}
            initial={language}
          />
        </LibraryProvider>
      </SpeechProvider>
    </SafeAreaProvider>
  );
}

/** The app as index.js registers it, with the native adapters. */
export default function VoxTactaApp({
  deviceLanguage,
}: {
  deviceLanguage?: string;
}) {
  const [speaker] = useState(() => createNativeSpeaker());
  const [files] = useState(() => createNativeLibraryFiles());
  return (
    <App
      layoutFile={nativeLayoutFile}
      welcomeFile={nativeWelcomeFile}
      adaptive={nativeAdaptiveFile}
      speaker={speaker}
      files={files}
      deviceLanguage={deviceLanguage}
    />
  );
}
