import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useI18n, type Translate } from '../i18n';
import { effectiveVoice, type Preferences, type Voice } from '../preferences';
import type { LocalVoice, VoiceStatus } from '../speech/Speaker';
import {
  useSpeechController,
  useSpeechSnapshot,
} from '../speech/SpeechContext';
import { Button } from '../ui/Button';
import { Disclosure } from '../ui/Disclosure';
import { Notice } from '../ui/Notice';
import { spacing } from '../ui/tokens';
import { Block, OptionRow } from './SettingsSection';

const speakerIcon = require('../ui/icons/speaker.png');

type Choice = { voice: Voice; label: string; unavailable?: boolean };

function choicesFor(
  voices: readonly LocalVoice[],
  saved: Voice,
  t: Translate,
): Choice[] {
  const choices: Choice[] = [{ voice: 'automatic', label: t('automatic') }];
  // Names and quality levels can repeat across providers. Only the ID selects a voice.
  const used = new Map<string, number>();
  voices.forEach(({ identifier, name, quality }) => {
    const label = quality === 'default' ? name : `${name} · ${t(quality)}`;
    const count = (used.get(label) ?? 0) + 1;
    used.set(label, count);
    choices.push({
      voice: `id:${identifier}`,
      label: count === 1 ? label : `${label} (${count})`,
    });
  });
  if (!choices.some(item => item.voice === saved)) {
    choices.push({ voice: saved, label: t('savedVoice'), unavailable: true });
  }
  return choices;
}

type Props = {
  settings: Preferences;
  busy: boolean;
  onChange: (change: Partial<Preferences>) => void;
  /** Whether the list of voices is shown; the warnings always are. */
  expanded: boolean;
  onToggle: () => void;
};

/**
 * The Voice row of Settings: the saved voice as the summary of a list of
 * Automatic and the local voices, each with its own sample.
 */
export function VoiceChoices({
  settings,
  busy,
  onChange,
  expanded,
  onToggle,
}: Props) {
  const { t, locale } = useI18n();
  const speech = useSpeechController();
  const { failure, playback } = useSpeechSnapshot();
  const voice = effectiveVoice(settings.voice);
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 500 || fontScale > 1.3;
  // Keep the entire hit area stable when Listen changes to Stop.
  const previewWidth = stacked ? undefined : 176 * Math.max(1, fontScale);
  const [inventory, setInventory] = useState<readonly LocalVoice[] | null>();
  const [status, setStatus] = useState<VoiceStatus>('unknown');
  const [preview, setPreview] = useState<Voice | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') setRevision(current => current + 1);
      else speech.leaveScreen();
    });
    return () => {
      subscription.remove();
      speech.leaveScreen();
    };
  }, [speech]);
  useEffect(() => {
    let current = true;
    setInventory(undefined);
    speech.listVoices(locale).then(result => {
      if (current) setInventory(result);
    });
    return () => {
      current = false;
    };
  }, [speech, locale, revision]);
  useEffect(() => {
    let current = true;
    setStatus('unknown');
    speech.voiceStatus({ language: locale, voice }).then(result => {
      if (current) setStatus(result);
    });
    return () => {
      current = false;
    };
  }, [speech, locale, voice, revision]);

  const options = choicesFor(inventory ?? [], voice, t);
  // A named voice is only known once the list arrives: avoid a passing
  // "Saved voice" while it loads.
  const summary =
    inventory === undefined && voice !== 'automatic'
      ? '…'
      : options.find(item => item.voice === voice)?.label ?? t('savedVoice');
  return (
    <>
      <Disclosure
        title={t('voice')}
        summary={summary}
        expanded={expanded}
        onToggle={() => {
          // Closing the list ends a sample, as leaving Settings does (D12).
          if (expanded) speech.leaveScreen();
          onToggle();
        }}
      >
        {options.map(item => {
          const selected = voice === item.voice;
          const playing = preview === item.voice && playback.phase !== 'idle';
          const listen = playing ? t('stopPreview') : t('listen');
          return (
            <View key={item.voice} style={styles.item}>
              <View style={[styles.row, stacked && styles.stack]}>
                <View style={!stacked && styles.name}>
                  <OptionRow
                    label={item.label}
                    selected={selected}
                    disabled={busy || item.unavailable}
                    onPress={() => {
                      if (item.voice === settings.voice && !settings.lowerPitch)
                        return;
                      speech.leaveScreen();
                      onChange({ voice: item.voice, lowerPitch: false });
                    }}
                  />
                </View>
                <View style={{ width: previewWidth }}>
                  <Button
                    large
                    label={listen}
                    emphasis="quiet"
                    icon={playing ? undefined : speakerIcon}
                    accessibilityLabel={`${listen} ${item.label}`}
                    disabled={busy || item.unavailable || status === 'missing'}
                    onPress={() => {
                      if (playing) {
                        speech.leaveScreen();
                        return;
                      }
                      setPreview(item.voice);
                      speech.preview(t('voiceSample'), {
                        language: locale,
                        voice: item.voice,
                      });
                    }}
                  />
                </View>
              </View>
              {failure && preview === item.voice && (
                <Notice
                  key={failure.requestId}
                  tone="error"
                  text={
                    failure.error === 'audioSessionFailed'
                      ? t('speechErrorAudio')
                      : t('previewUnavailable')
                  }
                />
              )}
            </View>
          );
        })}
      </Disclosure>
      {/* Warnings stay visible while the list is closed. */}
      {(status === 'fallback' ||
        status === 'missing' ||
        inventory === null) && (
        <Block>
          {status === 'fallback' && (
            <Notice tone="error" text={t('voiceFallback')} />
          )}
          {status === 'missing' && (
            <Notice tone="error" text={t('speechErrorNoVoice')} />
          )}
          {inventory === null && (
            <>
              <Notice tone="error" text={t('voiceListError')} />
              <Button
                label={t('retry')}
                onPress={() => setRevision(current => current + 1)}
              />
            </>
          )}
        </Block>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  item: { gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.xs, alignItems: 'stretch' },
  name: { flex: 1 },
  stack: { flexDirection: 'column' },
});
