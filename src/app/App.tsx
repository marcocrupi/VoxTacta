/**
 * Application root. During the Design System Foundation it shows the design
 * demonstration; M1 replaces it with the communication screen.
 *
 * @format
 */

import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../ui/theme';
import { DemoScreen } from './demo/DemoScreen';

export default function App() {
  const theme = useTheme();
  return (
    <SafeAreaProvider>
      <StatusBar barStyle={theme.statusBarStyle} />
      <DemoScreen />
    </SafeAreaProvider>
  );
}
