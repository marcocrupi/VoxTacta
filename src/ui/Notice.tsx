/**
 * @format
 */

import { useAccessibilityLocale } from './accessibilityLocale';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { useTheme } from './theme';
import { radius, spacing } from './tokens';

type NoticeProps = {
  text: string;
  /**
   * `error`: something did not happen, outlined in the notice color, exposed
   * as an alert and announced to VoiceOver when it appears. `status`: what
   * is happening now, outlined like a surface and not announced.
   */
  tone: 'error' | 'status';
  testID?: string;
};

/**
 * A short message in a bordered box, such as a save that failed or a save
 * in progress. An error is announced each time it appears: show a new error
 * by removing the old one first.
 */
export function Notice({ text, tone, testID }: NoticeProps) {
  const { colors } = useTheme();
  const locale = useAccessibilityLocale();
  useEffect(() => {
    if (tone === 'error') {
      AccessibilityInfo.announceForAccessibility(text);
    }
  }, [text, tone]);

  return (
    <View
      accessibilityLanguage={locale}
      testID={testID}
      accessible
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      style={[
        styles.notice,
        {
          borderColor: tone === 'error' ? colors.app.notice : colors.app.border,
          backgroundColor: colors.app.surface,
        },
      ]}
    >
      <AppText variant="body">{text}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    alignSelf: 'stretch',
    borderWidth: 2,
    borderRadius: radius.control,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
});
