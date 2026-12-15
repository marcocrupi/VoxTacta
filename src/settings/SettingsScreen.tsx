import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { languageNames, useI18n } from '../i18n';
import { languages, locales, type Preferences } from '../preferences';
import { useSpeechController } from '../speech/SpeechContext';
import { VoiceChoices } from './VoiceChoices';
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
  const { width, height, fontScale } = useWindowDimensions();
  const wide = width >= 860 && width > height && fontScale <= 1.5;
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
