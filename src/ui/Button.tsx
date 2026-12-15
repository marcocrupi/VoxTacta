/**
 * @format
 */

import { Pressable, StyleSheet, Text } from 'react-native';
import { textStyles } from './AppText';
import { useTheme } from './theme';
import { layout, radius, spacing, typography } from './tokens';

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** Replaces the visible label as the accessible name, e.g. for "4 × 6". */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /**
   * Selection state, for a button that is one of several options. Leave it
   * out for a plain action: no selection state is exposed then.
   */
  selected?: boolean;
  /** Not available now: exposed as disabled and ignores presses. */
  disabled?: boolean;
  /** `destructive`: an action that deletes, in the notice color. */
  tone?: 'accent' | 'destructive';
  /** `primary`: the main action of a screen or sheet, filled. */
  emphasis?: 'primary' | 'secondary';
};

/**
 * Application control (not a communication card): outlined in the brand
 * accent, filled when selected or primary. A destructive action is outlined
 * in the notice color; a disabled one in the secondary text color. It grows
 * with its text and never goes below the minimum control size.
 */
export function Button({
  label,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  selected,
  disabled = false,
  tone = 'accent',
  emphasis = 'secondary',
}: ButtonProps) {
  const { colors } = useTheme();
  const filled = !disabled && (selected === true || emphasis === 'primary');
  const ink = disabled
    ? colors.app.textSecondary
    : tone === 'destructive'
    ? colors.app.notice
    : colors.app.accent;
  const state =
    selected === undefined && !disabled
      ? undefined
      : {
          ...(selected === undefined ? {} : { selected }),
          ...(disabled ? { disabled } : {}),
        };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={state}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          borderColor: filled ? colors.app.accent : ink,
          backgroundColor: filled
            ? pressed
              ? colors.app.accentStrong
              : colors.app.accent
            : pressed
            ? colors.app.accentPressed
            : colors.app.background,
        },
      ]}
    >
      <Text
        dynamicTypeRamp={typography.button.dynamicTypeRamp}
        style={[
          textStyles.button,
          styles.label,
          { color: filled ? colors.app.onAccent : ink },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: layout.buttonMinHeight,
    minWidth: layout.minControlSize,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.control,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
  },
});
