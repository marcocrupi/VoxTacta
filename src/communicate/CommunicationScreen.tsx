/**
 * The communication screen: a grid whose cards speak their labels
 * (docs/ARCHITECTURE.md#modules). It turns card activations into speech
 * requests and shows what the speech controller reports: the speaking card
 * and the last failure.
 *
 * @format
 */

import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import type { SpeechError } from '../speech/Speaker';
import {
  useSpeechController,
  useSpeechSnapshot,
} from '../speech/SpeechContext';
import { SPEECH_LANGUAGE } from '../speech/speechController';
import { AppText } from '../ui/AppText';
import { CardGrid, type GridCard } from '../ui/CardGrid';
import { Screen } from '../ui/Screen';
import { useTheme } from '../ui/theme';
import { radius, spacing } from '../ui/tokens';

export type CommunicationGrid = {
  readonly id: string;
  readonly rows: number;
  readonly columns: number;
  readonly cards: readonly GridCard[];
};

type CommunicationScreenProps = {
  grid: CommunicationGrid;
  /** Shown at the start of the top bar, e.g. the control back to Home. */
  controls?: ReactNode;
};

/**
 * The message for a failure. Every other failure, also the native watchdog's
 * (the end of speech was not confirmed, or speech was too long), has the
 * generic message, which never suggests that the card was spoken.
 */
function failureMessage(error: SpeechError): string {
  switch (error) {
    case 'voiceUnavailable':
      return t('speechErrorNoVoice');
    case 'audioSessionFailed':
      return t('speechErrorAudio');
    default:
      return t('speechErrorGeneric');
  }
}

/**
 * A card speaks its label when it is activated (a completed press). The card
 * shows the speaking colors while the device reports its speech. A failure
 * shows an Italian message in the top bar, outside the grid, and is announced
 * to VoiceOver; it stays until speech starts or this visit ends. Empty cells
 * have no action. Leaving the screen stops its speech.
 */
export function CommunicationScreen({
  grid,
  controls,
}: CommunicationScreenProps) {
  const speech = useSpeechController();
  const { playback, failure } = useSpeechSnapshot();
  const { colors } = useTheme();

  // Disposal of the screen cancels speech; it is never replayed.
  useEffect(() => () => speech.leaveScreen(), [speech]);

  const message = failure ? failureMessage(failure.error) : null;
  // Each failure is a new object: announce every one, also a repeated error.
  useEffect(() => {
    if (failure) {
      AccessibilityInfo.announceForAccessibility(failureMessage(failure.error));
    }
  }, [failure]);

  const labels = new Map(grid.cards.map(card => [card.key, card.label]));
  const onCardPress = (key: string) => {
    const label = labels.get(key);
    if (label !== undefined) {
      speech.activate({ id: key, text: label });
    }
  };

  return (
    <Screen testID="communication-screen">
      <View style={styles.bar}>
        {controls}
        <View style={styles.status}>
          {message ? (
            <View
              accessible
              accessibilityRole="alert"
              style={[styles.notice, { borderColor: colors.app.notice }]}
            >
              <AppText variant="body">{message}</AppText>
            </View>
          ) : null}
        </View>
      </View>
      <CardGrid
        // A new grid starts with fresh measurements.
        key={grid.id}
        rows={grid.rows}
        columns={grid.columns}
        cards={grid.cards}
        onCardPress={onCardPress}
        speakingCardKey={playback.phase === 'speaking' ? playback.cardId : null}
        // The labels are spoken in Italian; VoiceOver reads them so too.
        labelLanguage={SPEECH_LANGUAGE}
        testID="communication-grid"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  status: {
    flex: 1,
    minWidth: 0,
  },
  notice: {
    alignSelf: 'flex-start',
    borderWidth: 2,
    borderRadius: radius.control,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
});
