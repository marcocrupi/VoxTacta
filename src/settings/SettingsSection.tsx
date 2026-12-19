/**
 * Building blocks of the Settings screen: grouped cards and their rows.
 *
 * @format
 */

import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { AppText } from '../ui/AppText';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing, typography } from '../ui/tokens';

const check = require('../ui/icons/check.png');

/** A heading followed by a card that holds the group's rows. */
export function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { app } = useTheme().colors;
  return (
    <View style={styles.section}>
      <AppText
        variant="heading"
        tone="secondary"
        accessibilityRole="header"
        style={styles.heading}
      >
        {title}
      </AppText>
      <View
        style={[
          styles.card,
          { backgroundColor: app.surface, borderColor: app.border },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/** Content of a card that is not a row of its own, with the row margins. */
export function Block({ children }: { children: ReactNode }) {
  return <View style={styles.block}>{children}</View>;
}

/** Decorative line between the rows of a card. */
export function Divider() {
  const { app } = useTheme().colors;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.divider, { backgroundColor: app.border }]}
    />
  );
}

/**
 * One option among several: a button with a selected state, shown by a
 * checkmark, a tinted fill and an accent outline.
 */
export function OptionRow({
  label,
  selected,
  disabled = false,
  accessibilityLanguage,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  accessibilityLanguage?: string;
  onPress: () => void;
}) {
  const { app } = useTheme().colors;
  const { locale } = useI18n();
  const filled = selected && !disabled;
  const ink = disabled ? app.textSecondary : app.textPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLanguage={accessibilityLanguage ?? locale}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          borderColor: filled ? app.accent : app.border,
          backgroundColor:
            filled || (pressed && !disabled) ? app.accentPressed : app.surface,
        },
      ]}
    >
      <View style={styles.mark}>
        {selected && (
          <Image
            source={check}
            accessible={false}
            accessibilityElementsHidden
            style={[
              styles.check,
              { tintColor: disabled ? app.textSecondary : app.accent },
            ]}
          />
        )}
      </View>
      <AppText
        variant="heading"
        style={[styles.optionLabel, !filled && styles.regular, { color: ink }]}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

/** A labelled value, read as one element. */
export function InfoRow({ label, value }: { label: string; value: string }) {
  const { locale } = useI18n();
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLanguage={locale}
      accessibilityLabel={`${label}: ${value}`}
      style={styles.info}
    >
      <AppText variant="body" tone="secondary">
        {label}
      </AppText>
      <AppText variant="body" style={styles.value}>
        {value}
      </AppText>
    </View>
  );
}

/** A row that opens something else, with a decorative chevron. */
export function LinkRow({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { app } = useTheme().colors;
  const { locale } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLanguage={locale}
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        pressed && { backgroundColor: app.accentPressed },
      ]}
    >
      <AppText variant="body" style={[styles.linkLabel, { color: app.accent }]}>
        {label}
      </AppText>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[styles.chevron, { borderColor: app.accent }]}
      />
    </Pressable>
  );
}

/** Matches a large Button, so an option and its action share a height. */
const OPTION_HEIGHT = layout.buttonMinHeight + spacing.lg;
const ROW_HEIGHT = layout.buttonMinHeight + spacing.md;

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  heading: { paddingHorizontal: spacing.md },
  card: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  block: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: spacing.md },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: OPTION_HEIGHT,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.control,
    borderWidth: 2,
  },
  // Keeps labels aligned whether or not the checkmark is shown.
  mark: { width: spacing.lg, alignItems: 'center' },
  check: { width: spacing.lg, height: spacing.lg },
  optionLabel: { flexShrink: 1 },
  regular: { fontWeight: typography.body.fontWeight },
  info: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: spacing.md,
  },
  value: { flexShrink: 1 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: ROW_HEIGHT,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
  },
  linkLabel: { flex: 1, fontWeight: typography.button.fontWeight },
  chevron: {
    width: 12,
    height: 12,
    marginRight: spacing.xxs,
    borderTopWidth: 3,
    borderRightWidth: 3,
    transform: [{ rotate: '45deg' }],
  },
});
