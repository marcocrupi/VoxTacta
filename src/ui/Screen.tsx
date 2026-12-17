/**
 * @format
 */

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './theme';
import { layout } from './tokens';

type ScreenProps = {
  children: ReactNode;
  testID?: string;
  margin?: number;
};

/**
 * A full screen on the theme background. Its content stays inside the safe
 * area plus the screen margin, so it never sits under the status bar, the
 * home indicator or rounded corners. Needs a SafeAreaProvider above it.
 */
export function Screen({
  children,
  testID,
  margin = layout.screenMargin,
}: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      style={[
        styles.screen,
        {
          backgroundColor: colors.app.background,
          paddingTop: insets.top + margin,
          paddingBottom: insets.bottom + margin,
          paddingLeft: insets.left + margin,
          paddingRight: insets.right + margin,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
