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
  // Leave room for two lines of scaled text below each symbol.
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
        <View style={[styles.choices, !stacked && styles.sideBySide]}>
          <Choice
            compact={compact}
            icon="keyboard"
            label={t('keyboard')}
            onPress={onKeyboard}
          />
          <Choice
            compact={compact}
            label={t('homeTitle')}
            onPress={onGrids}
            icon="grid"
          />
          <Choice
            compact={compact}
            label={t('settings')}
            onPress={onSettings}
            icon="settings"
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

function Choice({
  compact,
  icon,
  label,
  onPress,
}: {
  compact: boolean;
  icon: 'keyboard' | 'grid' | 'settings';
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
        styles.choice,
        compact && styles.compactChoice,
        {
          borderColor: app.accent,
          backgroundColor: pressed ? app.accentPressed : app.surface,
        },
      ]}
    >
      {!compact &&
        (icon === 'settings' ? (
          <Image
            source={require('../ui/icons/settings.png')}
            accessible={false}
            style={[styles.gear, { tintColor: app.accent }]}
          />
        ) : (
          <ChoiceIcon keyboard={icon === 'keyboard'} />
        ))}
      <AppText variant="title" style={compact ? styles.title : styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

function ChoiceIcon({ keyboard }: { keyboard?: boolean }) {
  const { app } = useTheme().colors;
  return (
    <View
      accessibilityElementsHidden
      pointerEvents="none"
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

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.xl,
  },
  compactContent: { paddingVertical: spacing.sm, gap: spacing.md },
  title: { textAlign: 'center' },
  choices: {
    width: '100%',
    maxWidth: 720,
    flexGrow: 1,
    maxHeight: 840,
    gap: spacing.lg,
  },
  sideBySide: { flexDirection: 'row', maxWidth: 1370, maxHeight: 480 },
  choice: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 226,
    padding: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    borderRadius: radius.card,
    borderWidth: 2,
  },
  compactChoice: {
    flexBasis: 'auto',
    minHeight: 2 * layout.buttonMinHeight,
    padding: spacing.xs,
  },
  label: {
    fontSize: typography.title.fontSize * 1.2,
    lineHeight: typography.title.lineHeight * 1.2,
    textAlign: 'center',
  },
  gear: { width: 108, height: 108 },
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
