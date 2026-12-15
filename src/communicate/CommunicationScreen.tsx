/**
 * The communication screen: a grid whose cards speak their labels
 * (docs/ARCHITECTURE.md#modules). It turns card activations into speech
 * requests and shows what the speech controller reports: the speaking card
 * and the last failure.
 *
 * @format
 */

import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import {
  useSpeechController,
  useSpeechSnapshot,
} from '../speech/SpeechContext';
import type { Voice } from '../preferences';
import { CardGrid, type GridCard } from '../ui/CardGrid';
import { Screen } from '../ui/Screen';
import { spacing } from '../ui/tokens';
import { CommunicationFeedback } from './CommunicationFeedback';

export type CommunicationGrid = {
  readonly id: string;
  readonly rows: number;
  readonly columns: number;
  readonly cards: readonly GridCard[];
};

type CommunicationScreenProps = {
  grid: CommunicationGrid;
  /** Navigation actions above the grid, separate from a speech error. */
  controls?: ReactNode;
  voice?: Voice;
};

/**
 * A card speaks its label when it is activated (a completed press). The card
 * shows the speaking colors while the device reports its speech. A failure
 * shows a localized message in the top bar, outside the grid, and is announced
 * to VoiceOver; it stays until speech starts or this visit ends. Empty cells
 * have no action. Leaving the screen stops its speech.
 */
export function CommunicationScreen({
  grid,
  controls,
  voice = 'automatic',
}: CommunicationScreenProps) {
  const { locale } = useI18n();
  const speech = useSpeechController();
  const { playback, failure, voiceFallback } = useSpeechSnapshot();

  // Disposal of the screen cancels speech; it is never replayed.
  useEffect(() => () => speech.leaveScreen(), [speech]);

  const labels = new Map(grid.cards.map(card => [card.key, card.label]));
  const onCardPress = (key: string) => {
    const label = labels.get(key);
    if (label !== undefined) {
      speech.activate({ id: key, text: label }, { language: locale, voice });
    }
  };

  return (
    <Screen testID="communication-screen">
      <View style={styles.bar}>{controls}</View>
      <CommunicationFeedback failure={failure} voiceFallback={voiceFallback} />
      <CardGrid
        // A new grid starts with fresh measurements.
        key={grid.id}
        rows={grid.rows}
        columns={grid.columns}
        cards={grid.cards}
        onCardPress={onCardPress}
        speakingCardKey={playback.phase === 'speaking' ? playback.cardId : null}
        labelLanguage={locale}
        testID="communication-grid"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
});
