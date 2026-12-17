/**
 * @format
 */

import { useAccessibilityLocale } from './accessibilityLocale';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  type ImageRequireSource,
} from 'react-native';
import { textStyles } from './AppText';
import { useTheme } from './theme';
import { layout, radius, spacing, typography } from './tokens';

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** Replaces the visible label as the accessible name, e.g. for "4 × 6". */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityLanguage?: string;
  /**
   * Selection state, for a button that is one of several options. Leave it
   * out for a plain action: no selection state is exposed then.
   */
  selected?: boolean;
  large?: boolean;
  /** Fit a single line beside the composer in a constrained keyboard. */
  compact?: boolean;
  /** Not available now: exposed as disabled and ignores presses. */
  disabled?: boolean;
  /** `destructive`: an action that deletes, in the notice color. */
  tone?: 'accent' | 'destructive';
  /** A tile puts the icon above the label, quiet actions use a neutral outline. */
  emphasis?: 'primary' | 'secondary' | 'quiet' | 'tile';
  /** Decorative template image. The label always names the action. */
  icon?: ImageRequireSource;
};

/**
 * Application control (not a communication card): outlined in the brand
 * accent, filled when selected or primary. A destructive action uses the
 * notice color, a disabled one the secondary text color. It grows
 * with its text and never goes below the minimum control size.
 */
export function Button({
  label,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityLanguage,
  selected,
  large = false,
  compact = false,
  disabled = false,
  tone = 'accent',
  emphasis = 'secondary',
  icon,
}: ButtonProps) {
  const { app } = useTheme().colors;
  const locale = useAccessibilityLocale();
  const filled = !disabled && (selected === true || emphasis === 'primary');
  const quiet = !filled && emphasis === 'quiet';
  const tile = emphasis === 'tile';
  const inlineIcon = icon !== undefined && !tile;
  const ink = disabled
    ? app.textSecondary
    : tone === 'destructive'
    ? app.notice
    : app.accent;
  const color = filled ? app.onAccent : ink;
  const borderColor = filled ? app.accent : quiet ? app.border : ink;
  const background = filled
    ? app.accent
    : quiet
    ? app.surface
    : tile && !disabled
    ? app.accentPressed
    : app.background;
  const pressedBackground = filled
    ? app.accentStrong
    : tile
    ? app.surface
    : app.accentPressed;
  const state =
    selected === undefined && !disabled
      ? undefined
      : {
          ...(selected === undefined ? {} : { selected }),
          ...(disabled ? { disabled } : {}),
        };

  return (
    <Pressable
      accessibilityLanguage={accessibilityLanguage ?? locale}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={state}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        large && styles.large,
        inlineIcon && styles.withIcon,
        tile && styles.tile,
        quiet && styles.quiet,
        {
          borderColor,
          backgroundColor: pressed ? pressedBackground : background,
        },
      ]}
    >
      {icon !== undefined ? (
        <Image
          source={icon}
          accessible={false}
          accessibilityElementsHidden
          style={[tile ? styles.tileIcon : styles.icon, { tintColor: color }]}
        />
      ) : null}
      <Text
        adjustsFontSizeToFit={compact}
        numberOfLines={compact ? 1 : undefined}
        maxFontSizeMultiplier={compact ? 1.25 : undefined}
        dynamicTypeRamp={typography.button.dynamicTypeRamp}
        style={[
          textStyles.button,
          styles.label,
          large && styles.largeLabel,
          inlineIcon && styles.iconLabel,
          { color },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function StartButton({
  label,
  onPress,
  disabled = false,
  compact = false,
}: Pick<ButtonProps, 'label' | 'onPress' | 'disabled' | 'compact'>) {
  const { app } = useTheme().colors;
  const locale = useAccessibilityLocale();
  const color = disabled ? app.textSecondary : app.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityLanguage={locale}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles.start,
        compact && styles.compact,
        {
          borderColor: color,
          backgroundColor: pressed ? app.accentPressed : app.background,
        },
      ]}
    >
      <Image
        source={require('./icons/home.png')}
        accessible={false}
        accessibilityElementsHidden
        style={[styles.tileIcon, { tintColor: color }]}
      />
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
  start: { minWidth: 80, paddingVertical: spacing.xxs },
  compact: {
    minWidth: layout.minControlSize,
    paddingHorizontal: spacing.xxs,
    paddingVertical: spacing.xxs,
  },
  label: {
    textAlign: 'center',
  },
  large: { minHeight: layout.buttonMinHeight + spacing.lg },
  largeLabel: { fontSize: 22, lineHeight: 28 },
  quiet: { borderWidth: 1 },
  tile: {
    minHeight: layout.buttonMinHeight * 2 + spacing.sm,
    gap: spacing.xs,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  tileIcon: { width: spacing.xl, height: spacing.xl },
  withIcon: { flexDirection: 'row', gap: spacing.xs },
  icon: { width: spacing.lg, height: spacing.lg },
  iconLabel: { flexShrink: 1 },
});
