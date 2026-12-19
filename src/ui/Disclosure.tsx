/**
 * @format
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAccessibilityLocale } from './accessibilityLocale';
import { AppText } from './AppText';
import { useTheme } from './theme';
import { layout, radius, spacing, typography } from './tokens';

type DisclosureProps = {
  title: string;
  /** The current value, shown beside the title and read with it. */
  summary: string;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
};

/**
 * A collapsible group of options: one button named by its title and current
 * value that exposes its expanded state, followed by its content while
 * expanded. Nothing animates (UI-7): the content appears and goes at once.
 */
export function Disclosure({
  title,
  summary,
  expanded,
  onToggle,
  children,
}: DisclosureProps) {
  const { app } = useTheme().colors;
  const locale = useAccessibilityLocale();
  return (
    <View style={styles.group}>
      <Pressable
        accessibilityRole="button"
        accessibilityLanguage={locale}
        accessibilityLabel={`${title}, ${summary}`}
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.header,
          pressed && { backgroundColor: app.accentPressed },
        ]}
      >
        <View style={styles.text}>
          <AppText variant="body" style={styles.title}>
            {title}
          </AppText>
          <AppText
            variant="body"
            style={[styles.summary, { color: app.accent }]}
          >
            {summary}
          </AppText>
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={[
            styles.chevron,
            expanded ? styles.up : styles.down,
            { borderColor: app.accent },
          ]}
        />
      </Pressable>
      {expanded && <View style={styles.content}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.buttonMinHeight + spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
  },
  // Title and value share a line while they fit; the value wraps below.
  text: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: spacing.md,
  },
  title: { fontWeight: typography.button.fontWeight },
  summary: { fontWeight: typography.button.fontWeight, flexShrink: 1 },
  chevron: {
    width: 14,
    height: 14,
    marginHorizontal: spacing.xxs,
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  down: { transform: [{ rotate: '135deg' }], marginTop: -spacing.xs },
  up: { transform: [{ rotate: '-45deg' }], marginTop: spacing.xs },
  content: { gap: spacing.xs, paddingHorizontal: spacing.md },
});
