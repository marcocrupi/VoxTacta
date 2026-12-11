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
};

/**
 * Application control (not a communication card): outlined in the brand
 * accent, filled when selected. It grows with its text and never goes below
 * the minimum control size.
 */
export function Button({
  label,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  selected,
}: ButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          borderColor: colors.app.accent,
          backgroundColor: selected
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
          { color: selected ? colors.app.onAccent : colors.app.accent },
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
