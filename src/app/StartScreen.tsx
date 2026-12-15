/**
 * @format
 */

import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { t } from '../i18n';
import { AppText } from '../ui/AppText';
import { Screen } from '../ui/Screen';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing, typography } from '../ui/tokens';

type StartProps = {
  onKeyboard: () => void;
  onGrids: () => void;
};

export function StartScreen({ onKeyboard, onGrids }: StartProps) {
  const { width, height } = useWindowDimensions();
  const stacked = height > width || width < 720;
  // Leave room for two lines of scaled text below each symbol.
  const compact = width < 600 || height < (stacked ? 960 : 600);
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          compact && styles.compactContent,
        ]}
        alwaysBounceVertical={false}
      >
        <AppText
          variant="title"
          accessibilityRole="header"
          style={styles.title}
        >
          {t('appName')}
        </AppText>
        <View style={[styles.choices, !stacked && styles.sideBySide]}>
          <Choice
            compact={compact}
            keyboard
            label={t('keyboard')}
            onPress={onKeyboard}
          />
          <Choice compact={compact} label={t('homeTitle')} onPress={onGrids} />
        </View>
      </ScrollView>
    </Screen>
  );
}

function Choice({
  compact,
  keyboard,
  label,
  onPress,
}: {
  compact: boolean;
  keyboard?: boolean;
  label: string;
  onPress: () => void;
}) {
  const { app } = useTheme().colors;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLanguage="it-IT"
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
      {!compact && <ChoiceIcon keyboard={keyboard} />}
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
  sideBySide: { flexDirection: 'row', maxWidth: 1120, maxHeight: 480 },
  choice: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 240,
    padding: spacing.lg,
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
    fontSize: typography.title.fontSize * 1.5,
    lineHeight: typography.title.lineHeight * 1.5,
    textAlign: 'center',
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
