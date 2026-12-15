/**
 * @format
 */

import { useAccessibilityLocale } from './accessibilityLocale';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, TextInput, View } from 'react-native';
import { AppText, textStyles } from './AppText';
import { useTheme } from './theme';
import { layout, radius, spacing, typography } from './tokens';

type TextFieldProps = {
  /** Shown above the input and used as its accessible name. */
  label: string;
  /** The text when the field appears; the field then owns its text. */
  initialValue: string;
  /** Reports every change, so that the owner knows the current text. */
  onChangeText: (text: string) => void;
  /** Shown below the input and given as its hint; none when null. */
  error?: string | null;
  /** Several lines, for a card label. */
  multiline?: boolean;
  editable?: boolean;
  testID?: string;
};

/**
 * A labelled text input on a surface. It is uncontrolled: the input keeps
 * its own text and reports each change, and React never writes the text
 * back. A controlled input lost a typed character on the iOS simulator when
 * a stale value from JavaScript overwrote a newer keystroke (M2A runtime
 * witness); fast keyboards, hardware or Switch Control, could do the same.
 * It has no length limit: text is never cut while typed; a value too long
 * for the data is refused with a message when it is submitted. An error outlines the input in the notice color,
 * becomes its hint, so VoiceOver reads it with the field, and is announced
 * when it appears.
 */
export function TextField({
  label,
  initialValue,
  onChangeText,
  error = null,
  multiline = false,
  editable = true,
  testID,
}: TextFieldProps) {
  const { colors } = useTheme();
  const locale = useAccessibilityLocale();
  // Announced when it appears, as VoiceOver may be elsewhere on the screen.
  useEffect(() => {
    if (error) {
      AccessibilityInfo.announceForAccessibility(error);
    }
  }, [error]);

  return (
    <View style={multiline ? styles.multilineField : styles.field}>
      <AppText
        variant={multiline ? 'body' : 'caption'}
        tone={multiline ? 'primary' : 'secondary'}
        style={multiline ? styles.multilineLabel : undefined}
        accessible={false}
      >
        {label}
      </AppText>
      <TextInput
        accessibilityLanguage={locale}
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={error ?? undefined}
        defaultValue={initialValue}
        onChangeText={onChangeText}
        editable={editable}
        multiline={multiline}
        // TextInput has no Dynamic Type ramp: it scales with the text size
        // setting (allowFontScaling, on by default).
        style={[
          textStyles.body,
          styles.input,
          multiline ? styles.multiline : null,
          {
            backgroundColor: colors.app.surface,
            borderColor: error ? colors.app.notice : colors.app.border,
            color: colors.app.textPrimary,
          },
        ]}
      />
      {error ? (
        <AppText variant="body" style={{ color: colors.app.notice }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: spacing.xxs,
  },
  multilineField: { gap: spacing.xs },
  multilineLabel: { fontWeight: typography.button.fontWeight },
  input: {
    minHeight: layout.buttonMinHeight,
    borderWidth: 2,
    borderRadius: radius.control,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  multiline: {
    minHeight: 120,
    borderRadius: radius.card,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    textAlignVertical: 'top',
  },
});
