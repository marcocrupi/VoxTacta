/**
 * @format
 */

import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useI18n } from '../i18n';
import { AppText } from '../ui/AppText';
import { Screen } from '../ui/Screen';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing, typography } from '../ui/tokens';

type StartProps = {
  onKeyboard: () => void;
  onGrids: () => void;
  onSettings: () => void;
};

export function StartScreen({ onKeyboard, onGrids, onSettings }: StartProps) {
  const { t } = useI18n();
  const { width, height, fontScale } = useWindowDimensions();
  const stacked = height > width || width < 920 || fontScale > 1.3;
  // Leave room for the symbol, the title and the description of each card.
  const compact =
    width < 600 || height < (stacked ? 920 : 500) || fontScale > 1.3;
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          compact && styles.compactContent,
        ]}
        alwaysBounceVertical={false}
      >
        <View
          style={[
            styles.choices,
            stacked ? styles.stackedChoices : styles.wideChoices,
            compact && styles.compactChoices,
          ]}
        >
          <View style={[styles.main, !stacked && styles.sideBySide]}>
            <Choice
              compact={compact}
              stacked={stacked}
              icon="keyboard"
              label={t('keyboard')}
              description={t('keyboardDescription')}
              onPress={onKeyboard}
            />
            <Choice
              compact={compact}
              stacked={stacked}
              icon="grid"
              label={t('homeTitle')}
              description={t('gridsDescription')}
              onPress={onGrids}
            />
          </View>
          <SettingsBar label={t('settings')} onPress={onSettings} />
        </View>
      </ScrollView>
    </Screen>
  );
}

/**
 * A main destination: a large card with a symbol, its name and a short
 * description, which is also the button's accessibility hint.
 */
function Choice({
  compact,
  stacked,
  icon,
  label,
  description,
  onPress,
}: {
  compact: boolean;
  stacked: boolean;
  icon: 'keyboard' | 'grid';
  label: string;
  description: string;
  onPress: () => void;
}) {
  const { app } = useTheme().colors;
  const { locale } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLanguage={locale}
      accessibilityLabel={label}
      accessibilityHint={description}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        stacked ? styles.stackedChoice : styles.wideChoice,
        compact && styles.compactChoice,
        {
          borderColor: app.accent,
          backgroundColor: pressed ? app.accentPressed : app.surface,
        },
      ]}
    >
      {({ pressed }) => (
        <>
          {!compact && (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              style={[
                styles.plate,
                { backgroundColor: pressed ? app.surface : app.accentPressed },
              ]}
            >
              <ChoiceIcon keyboard={icon === 'keyboard'} />
            </View>
          )}
          <View style={styles.text}>
            <AppText
              variant="title"
              style={compact ? styles.title : styles.label}
            >
              {label}
            </AppText>
            <AppText variant="body" tone="secondary" style={styles.description}>
              {description}
            </AppText>
          </View>
        </>
      )}
    </Pressable>
  );
}

/** Settings: a quieter, full-width bar below the main destinations. */
function SettingsBar({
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
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.bar,
        {
          borderColor: pressed ? app.accent : app.border,
          backgroundColor: pressed ? app.accentPressed : app.surface,
        },
      ]}
    >
      <Image
        source={require('../ui/icons/settings.png')}
        accessible={false}
        style={[styles.barGear, { tintColor: app.accent }]}
      />
      <AppText variant="title" style={[styles.barLabel, { color: app.accent }]}>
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

function ChoiceIcon({ keyboard }: { keyboard?: boolean }) {
  const { app } = useTheme().colors;
  return (
    <View
      style={
        keyboard
          ? [styles.keyboard, { backgroundColor: app.accent }]
          : styles.grid
      }
    >
      {keyboard ? (
        <>
          {['top', 'bottom'].map(row => (
            <View key={row} style={styles.keys}>
              {[0, 1, 2, 3, 4, 5].map(key => (
                <View
                  key={key}
                  style={[styles.key, { backgroundColor: app.onAccent }]}
                />
              ))}
            </View>
          ))}
          <View style={[styles.space, { backgroundColor: app.onAccent }]} />
        </>
      ) : (
        [0, 1, 2, 3].map(cell => (
          <View
            key={cell}
            style={[styles.cell, { backgroundColor: app.accent }]}
          />
        ))
      )}
    </View>
  );
}

/** Corner radius of the main Start cards: rounder than ordinary cards. */
const CHOICE_RADIUS = 24;

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  compactContent: { paddingVertical: spacing.sm },
  choices: { width: '100%', gap: spacing.lg },
  stackedChoices: { maxWidth: 720 },
  wideChoices: { maxWidth: 1370, flexGrow: 1, maxHeight: 640 },
  compactChoices: { gap: spacing.md },
  main: { gap: spacing.lg },
  sideBySide: { flexDirection: 'row', flexGrow: 1 },
  choice: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: CHOICE_RADIUS,
    borderWidth: 2,
  },
  // Side by side the cards share the width; the row's height fits the taller.
  wideChoice: { flexGrow: 1, flexBasis: 0, minHeight: 300 },
  // Stacked, each card keeps its content height, so nothing is clipped.
  stackedChoice: { minHeight: 340 },
  compactChoice: {
    minHeight: 2 * layout.buttonMinHeight,
    padding: spacing.md,
  },
  plate: {
    width: 200,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: CHOICE_RADIUS,
  },
  text: { alignItems: 'center', gap: spacing.xs, maxWidth: 460 },
  title: { textAlign: 'center' },
  label: {
    fontSize: typography.title.fontSize * 1.2,
    lineHeight: typography.title.lineHeight * 1.2,
    textAlign: 'center',
  },
  description: { textAlign: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 2 * layout.buttonMinHeight,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 2,
  },
  barGear: { width: 40, height: 40 },
  barLabel: { flexShrink: 1, flexGrow: 1 },
  chevron: {
    width: 14,
    height: 14,
    marginRight: spacing.xxs,
    borderTopWidth: 3,
    borderRightWidth: 3,
    transform: [{ rotate: '45deg' }],
  },
  grid: { width: 104, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  cell: { width: 48, height: 48, borderRadius: radius.control },
  keyboard: {
    padding: spacing.sm,
    gap: spacing.xs,
    borderRadius: radius.card,
    alignItems: 'center',
  },
  keys: { flexDirection: 'row', gap: spacing.xs },
  key: { width: 18, height: 18, borderRadius: spacing.xxs },
  space: { width: 88, height: spacing.md, borderRadius: spacing.xxs },
});
