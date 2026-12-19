import { useRef, useState } from 'react';
import type { AdaptiveStore } from '../library/adaptiveStore';
import { AdaptiveSection } from './AdaptiveSection';
import { BackupSection } from './BackupSection';
import { WelcomeSheet } from './WelcomeSheet';
import { useLibrarySnapshot } from '../library/LibraryContext';
import {
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { languageNames, useI18n } from '../i18n';
import {
  languages,
  locales,
  type KeyboardLayout,
  type Preferences,
} from '../preferences';
import { useSpeechController } from '../speech/SpeechContext';
import { VoiceChoices } from './VoiceChoices';
import { AppText } from '../ui/AppText';
import { Button, StartButton } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { spacing } from '../ui/tokens';

type Props = {
  keyboard: {
    layout: KeyboardLayout;
    error: boolean;
    select: (layout: KeyboardLayout) => void;
  };
  learning: AdaptiveStore;
  settings: Preferences;
  onChange: (change: Partial<Preferences>) => void;
  onStart: () => void;
  busy: boolean;
  error?: string;
};
const check = require('../ui/icons/check.png');

export function SettingsScreen({
  keyboard,
  settings,
  learning,
  onChange,
  onStart,
  busy,
  error,
}: Props) {
  const { t, language, locale } = useI18n();
  // The voice inventory changes height on return from a picker and when
  // a restore switches locale. Keep feedback in view until the user scrolls.
  const scroll = useRef<ScrollViewInstance>(null);
  const followBackup = useRef(false);
  const library = useLibrarySnapshot();
  const speech = useSpeechController();
  const { width, height, fontScale } = useWindowDimensions();
  const wide = width >= 860 && width > height && fontScale <= 1.5;
  const [about, setAbout] = useState(false);
  return (
    <Screen>
      <ScrollView
        ref={scroll}
        onScrollBeginDrag={() => {
          followBackup.current = false;
        }}
        onContentSizeChange={() => {
          if (!followBackup.current) return;
          requestAnimationFrame(() => {
            if (followBackup.current) {
              scroll.current?.scrollToEnd({ animated: false });
            }
          });
        }}
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
      >
        <View style={styles.top}>
          <StartButton label={t('start')} onPress={onStart} disabled={busy} />
          <AppText variant="title" accessibilityRole="header">
            {t('settings')}
          </AppText>
        </View>
        <View style={[styles.groups, wide && styles.sideBySide]}>
          <View style={[styles.group, wide && styles.column]}>
            <AppText variant="title" accessibilityRole="header">
              {t('language')}
            </AppText>
            <View style={styles.choices}>
              {languages.map(lang => (
                <Button
                  key={lang}
                  large
                  label={languageNames[lang]}
                  accessibilityLanguage={locales[lang]}
                  selected={language === lang}
                  disabled={busy}
                  icon={language === lang ? check : undefined}
                  onPress={() => {
                    if (lang !== language) {
                      speech.leaveScreen();
                      onChange({ language: lang });
                    }
                  }}
                />
              ))}
            </View>
          </View>
          <View style={[styles.group, wide && styles.column]}>
            <VoiceChoices
              key={locale}
              settings={settings}
              busy={busy}
              onChange={onChange}
            />
          </View>
        </View>
        <View style={styles.group}>
          <AppText variant="title" accessibilityRole="header">
            {t('keyboardLayout')}
          </AppText>
          <View style={styles.choices}>
            {(['alphabetical', 'qwerty'] as const).map(value => {
              const selected = keyboard.layout === value;
              return (
                <Button
                  key={value}
                  large
                  label={value === 'qwerty' ? 'QWERTY' : t('alphabetical')}
                  selected={selected}
                  disabled={busy}
                  icon={selected ? check : undefined}
                  onPress={() => {
                    keyboard.select(value);
                  }}
                />
              );
            })}
          </View>
          {keyboard.error && <Notice tone="error" text={t('layoutError')} />}
        </View>
        <AdaptiveSection learning={learning} busy={busy} />
        <BackupSection
          busy={busy}
          onBegin={() => {
            followBackup.current = true;
          }}
        />
        <View style={styles.group}>
          <AppText variant="title" accessibilityRole="header">
            {t('aboutTitle')}
          </AppText>
          <View style={styles.choices}>
            <Button
              large
              label={t('welcomeTitle')}
              onPress={() => setAbout(true)}
            />
          </View>
        </View>
        {busy &&
          library.status === 'ready' &&
          library.activity !== 'backup' && (
            <Notice tone="status" text={t('saving')} />
          )}
        {error && <Notice tone="error" text={error} />}
      </ScrollView>
      {about && <WelcomeSheet first={false} onClose={() => setAbout(false)} />}
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 1000,
    alignSelf: 'center',
    paddingVertical: spacing.md,
    gap: spacing.xl,
  },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.lg,
  },
  group: { gap: spacing.md },
  groups: { gap: spacing.xl },
  sideBySide: { flexDirection: 'row' },
  column: { flex: 1 },
  choices: { gap: spacing.sm },
});
