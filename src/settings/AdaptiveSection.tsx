import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { AdaptiveStore } from '../library/adaptiveStore';
import { useI18n } from '../i18n';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Sheet } from '../ui/Sheet';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing, typography } from '../ui/tokens';
import { Block } from './SettingsSection';

/**
 * What learning does and when, where its data stays and what it could
 * reveal, then that turning it off keeps the data (PO P4.2.1).
 */
const explanation = [
  'learningPurpose',
  'learningPrivacy',
  'learningKeep',
] as const;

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
  // The knob follows the state; a disabled switch drops the accent.
  const on = enabled && !disabled;
  const fill = !enabled
    ? app.background
    : disabled
    ? app.textSecondary
    : app.accent;
  return (
    <Block>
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
            backgroundColor: pressed ? app.accentPressed : app.surface,
          },
        ]}
      >
        <AppText variant="body" style={styles.label}>
          {t('personalized')}
        </AppText>
        <View style={styles.state}>
          <AppText
            variant="body"
            style={[
              styles.stateText,
              { color: on ? app.accent : app.textSecondary },
            ]}
          >
            {t(enabled ? 'learningOn' : 'learningOff')}
          </AppText>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.track,
              {
                backgroundColor: fill,
                borderColor: enabled ? fill : app.border,
              },
              enabled && styles.trackOn,
            ]}
          >
            <View
              style={[
                styles.knob,
                { backgroundColor: enabled ? app.onAccent : app.border },
              ]}
            />
          </View>
        </View>
      </Pressable>
      {explanation.map(key => (
        <AppText key={key} variant="body" tone="secondary">
          {t(key)}
        </AppText>
      ))}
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
    </Block>
  );
}
const styles = StyleSheet.create({
  toggle: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // With wrapping, lines start at the top of the minimum height: center them.
    alignContent: 'center',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: layout.buttonMinHeight + spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.control,
    borderWidth: 2,
  },
  label: { flexShrink: 1, fontWeight: typography.button.fontWeight },
  state: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stateText: { fontWeight: typography.button.fontWeight },
  track: {
    width: 56,
    height: 32,
    padding: 2,
    borderRadius: 16,
    borderWidth: 2,
    justifyContent: 'center',
  },
  trackOn: { alignItems: 'flex-end' },
  knob: { width: 24, height: 24, borderRadius: 12 },
});
