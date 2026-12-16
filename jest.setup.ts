/**
 * Global Jest setup. Mock only native boundaries here; see docs/TESTING.md.
 *
 * @format
 */

import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

// Native boundary: safe-area insets are measured natively. Without native
// metrics the real SafeAreaProvider renders no children in Jest. The library's
// official mock supplies fixed metrics (320x640 frame, zero insets).
jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);

// The RN preset does not lay out native text. Supply one complete line for
// suggestion interactions. Overflow and partial lines are tested explicitly.
// Real line breaks and dimensions require the standalone tablet checks.
jest.mock('react-native/Libraries/Text/Text', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const Text = jest.requireActual(
    '@react-native/jest-preset/jest/mocks/Text',
  ).default;
  function NativeText(props: import('react-native').TextProps) {
    const { testID, children, onTextLayout } = props;
    React.useLayoutEffect(() => {
      if (testID === 'suggestion-text' && onTextLayout) {
        onTextLayout({
          nativeEvent: {
            lines: [{ text: children, y: 0, height: 22, width: 80 }],
          },
        } as Parameters<typeof onTextLayout>[0]);
      }
    }, [testID, children, onTextLayout]);
    return React.createElement(Text, props);
  }
  return { __esModule: true, default: NativeText };
});
