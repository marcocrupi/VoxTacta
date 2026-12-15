import { useEffect, useState } from 'react';
import {
  AppState,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { languageNames, useI18n } from '../i18n';
import { languages, locales, voices, type Preferences } from '../preferences';
import { useSpeechController } from '../speech/SpeechContext';
import type { VoiceStatus } from '../speech/Speaker';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { spacing } from '../ui/tokens';

type Props = {
  settings: Preferences;
  onChange: (change: Partial<Preferences>) => void;
  onStart: () => void;
  busy: boolean;
  error?: string;
};
const check = require('../ui/icons/check.png');

export function SettingsScreen({
  settings,
  onChange,
  onStart,
  busy,
  error,
}: Props) {
  const { t, language, locale } = useI18n();
  const speech = useSpeechController();
  const { voice } = settings;
  const { width, height, fontScale } = useWindowDimensions();
  const wide = width >= 860 && width > height && fontScale <= 1.5;
  const [status, setStatus] = useState<VoiceStatus>('unknown');
  useEffect(() => {
    let generation = 0;
    function inspect() {
      const current = ++generation;
      setStatus('unknown');
      speech.voiceStatus({ language: locale, voice }).then(result => {
        if (generation === current) setStatus(result);
      });
    }
    inspect();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') inspect();
    });
    return () => {
      ++generation;
      subscription.remove();
    };
  }, [speech, locale, voice]);

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
      >
        <View style={styles.top}>
          <Button label={t('start')} onPress={onStart} disabled={busy} />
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
                    if (lang !== language) onChange({ language: lang });
                  }}
                />
              ))}
            </View>
          </View>
          <View style={[styles.group, wide && styles.column]}>
            <AppText variant="title" accessibilityRole="header">
              {t('voice')}
            </AppText>
            <View style={styles.choices}>
              {voices.map(item => (
                <Button
                  key={item}
                  large
                  label={t(item)}
                  selected={voice === item}
                  disabled={busy}
                  icon={voice === item ? check : undefined}
                  onPress={() => {
                    if (item !== voice) onChange({ voice: item });
                  }}
                />
              ))}
            </View>
            {status === 'fallback' && (
              <Notice tone="error" text={t('voiceFallback')} />
            )}
            {status === 'missing' && (
              <Notice tone="error" text={t('speechErrorNoVoice')} />
            )}
          </View>
        </View>
        {busy && <Notice tone="status" text={t('saving')} />}
        {error && <Notice tone="error" text={error} />}
      </ScrollView>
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
