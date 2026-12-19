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
import {
  Block,
  Divider,
  LinkRow,
  OptionRow,
  SettingsSection,
} from './SettingsSection';
import { AppText } from '../ui/AppText';
import { StartButton } from '../ui/Button';
import { Disclosure } from '../ui/Disclosure';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { spacing, typography } from '../ui/tokens';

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
  const [about, setAbout] = useState(false);
  // Both lists start closed on each visit and open independently.
  const [languageOpen, setLanguageOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  // Opening or closing a list is the user's own move: stop following
  // backup feedback, or the list just opened would scroll out of view.
  const toggle = (set: typeof setLanguageOpen) => () => {
    followBackup.current = false;
    set(open => !open);
  };
  const { width, fontScale } = useWindowDimensions();
  const sideBySide = width >= 500 && fontScale <= 1.3;
  return (
    <Screen>
      <ScrollView
        ref={scroll}
        testID="settings-scroll"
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
        <SettingsSection title={t('languageAndVoice')}>
          <Disclosure
            title={t('language')}
            summary={languageNames[language]}
            expanded={languageOpen}
            onToggle={toggle(setLanguageOpen)}
          >
            {languages.map(lang => (
              <OptionRow
                key={lang}
                label={languageNames[lang]}
                accessibilityLanguage={locales[lang]}
                selected={language === lang}
                disabled={busy}
                onPress={() => {
                  if (lang !== language) {
                    speech.leaveScreen();
                    onChange({ language: lang });
                  }
                }}
              />
            ))}
          </Disclosure>
          <Divider />
          <VoiceChoices
            key={locale}
            settings={settings}
            busy={busy}
            onChange={onChange}
            expanded={voiceOpen}
            onToggle={toggle(setVoiceOpen)}
          />
        </SettingsSection>
        <SettingsSection title={t('keyboard')}>
          <Block>
            <AppText
              variant="body"
              accessibilityRole="header"
              style={styles.label}
            >
              {t('keyboardLayout')}
            </AppText>
            <View style={[styles.choices, sideBySide && styles.row]}>
              {(['alphabetical', 'qwerty'] as const).map(value => (
                <View key={value} style={sideBySide && styles.column}>
                  <OptionRow
                    label={value === 'qwerty' ? 'QWERTY' : t('alphabetical')}
                    selected={keyboard.layout === value}
                    disabled={busy}
                    onPress={() => {
                      keyboard.select(value);
                    }}
                  />
                </View>
              ))}
            </View>
            {keyboard.error && <Notice tone="error" text={t('layoutError')} />}
          </Block>
          <Divider />
          <AdaptiveSection learning={learning} busy={busy} />
        </SettingsSection>
        {library.status === 'ready' && (
          <SettingsSection title={t('backupTitle')}>
            <BackupSection
              busy={busy}
              onBegin={() => {
                followBackup.current = true;
              }}
            />
          </SettingsSection>
        )}
        <SettingsSection title={t('aboutTitle')}>
          <LinkRow label={t('welcomeTitle')} onPress={() => setAbout(true)} />
        </SettingsSection>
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
    maxWidth: 760,
    alignSelf: 'center',
    paddingVertical: spacing.md,
    gap: spacing.lg,
  },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.lg,
  },
  label: { fontWeight: typography.button.fontWeight },
  choices: { gap: spacing.xs },
  row: { flexDirection: 'row' },
  column: { flex: 1 },
});
