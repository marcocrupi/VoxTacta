/**
 * Composition root (docs/ARCHITECTURE.md): creates the speech controller
 * over a Speaker and provides it to the screens. The default export uses the
 * native Speaker (VoxSpeech); tests render App with the in-memory one.
 *
 * @format
 */

import { useLayoutEffect, useState } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createNativeSpeaker } from '../speech/nativeSpeaker';
import type { Speaker } from '../speech/Speaker';
import { SpeechProvider } from '../speech/SpeechContext';
import { SpeechController } from '../speech/speechController';
import { useTheme } from '../ui/theme';
import { DemoScreen } from './demo/DemoScreen';

type AppProps = {
  /** Fixed for the lifetime of the app. */
  speaker: Speaker;
};

export function App({ speaker }: AppProps) {
  const theme = useTheme();
  const [controller] = useState(() => new SpeechController(speaker));
  // Listens before any user input can reach the screen; detaching cancels
  // the speech in progress.
  useLayoutEffect(() => controller.attach(), [controller]);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={theme.statusBarStyle} />
      <SpeechProvider controller={controller}>
        <DemoScreen />
      </SpeechProvider>
    </SafeAreaProvider>
  );
}

/** The app as index.js registers it, with the native Speaker. */
export default function VoxTactaApp() {
  const [speaker] = useState(() => createNativeSpeaker());
  return <App speaker={speaker} />;
}
