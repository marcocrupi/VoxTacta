import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { AdaptiveStore } from '../library/adaptiveStore';
import { useI18n } from '../i18n';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Sheet } from '../ui/Sheet';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing } from '../ui/tokens';

export function AdaptiveSection({
  learning,
  busy,
}: {
  learning: AdaptiveStore;
  busy: boolean;
}) {
  const { t, locale } = useI18n();
  const { app } = useTheme().colors;
  const [confirm, setConfirm] = useState(false);
  const {
    data: { enabled },
    status,
  } = useSyncExternalStore(learning.subscribe, learning.snapshot);
  const disabled = busy || status === 'loading' || status === 'unavailable';
  const cancel = () => setConfirm(false);
  return (
    <View style={styles.section}>
      <AppText variant="title" accessibilityRole="header">
        {t('keyboard')}
      </AppText>
      <AppText variant="body" tone="secondary">
        {t('learningInfo')}
      </AppText>
      <Pressable
        accessibilityRole="switch"
        accessibilityLanguage={locale}
        accessibilityLabel={t('personalized')}
        accessibilityState={{ checked: enabled, disabled }}
        disabled={disabled}
        onPress={() => learning.setEnabled(!enabled)}
        style={({ pressed }) => [
          styles.toggle,
          {
            borderColor: disabled ? app.border : app.accent,
            backgroundColor: pressed ? app.surface : app.background,
          },
        ]}
      >
        <AppText variant="body">{t('personalized')}</AppText>
        <AppText
          variant="body"
          style={[
            styles.state,
            {
              color: enabled ? app.onAccent : app.textPrimary,
              backgroundColor: enabled ? app.accent : app.surface,
            },
          ]}
        >
          {t(enabled ? 'learningOn' : 'learningOff')}
        </AppText>
      </Pressable>
      <Button
        label={t('resetWords')}
        disabled={busy}
        tone="destructive"
        onPress={() => setConfirm(true)}
      />
      {status === 'cleared' && (
        <Notice tone="status" text={t('wordsCleared')} />
      )}
      {status === 'saving' && <Notice tone="status" text={t('saving')} />}
      {(status === 'unavailable' || status === 'failed') && (
        <>
          <Notice
            tone={status === 'failed' ? 'error' : 'status'}
            text={t('learningError')}
          />
          <Button
            label={t('retrySuggestions')}
            disabled={busy}
            onPress={() => learning.retry()}
          />
        </>
      )}
      {confirm && (
        <Sheet
          title={t('resetWords')}
          onRequestClose={cancel}
          actions={
            <>
              <Button label={t('cancel')} onPress={cancel} />
              <Button
                label={t('resetAll')}
                tone="destructive"
                disabled={busy}
                onPress={() => {
                  cancel();
                  learning.reset();
                }}
              />
            </>
          }
        >
          <AppText variant="body">{t('resetExplain')}</AppText>
        </Sheet>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  state: {
    fontWeight: '600',
    borderRadius: radius.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  section: { gap: spacing.md },
  toggle: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.control,
    borderWidth: 2,
    minHeight: layout.buttonMinHeight,
  },
});
