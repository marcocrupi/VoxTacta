/**
 * The grid editor: the cards of one grid at their fixed cells, each card and
 * each empty cell opening a sheet that changes it.
 *
 * @format
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { useLibraryStore } from '../library/LibraryContext';
import type { StoreActivity } from '../library/libraryStore';
import type { CardId, Grid } from '../library/types';
import { SPEECH_LANGUAGE } from '../speech/speechController';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { CardGrid } from '../ui/CardGrid';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { spacing } from '../ui/tokens';
import type { CardDraft } from './useSave';
import { CardSheet } from './CardSheet';

type EditorScreenProps = {
  initialDraft?: CardDraft;
  grid: Grid;
  activity: StoreActivity;
  onDone: () => void;
};

type EditorSheet =
  | { kind: 'add'; row: number; column: number }
  | { kind: 'edit'; cardId: CardId };

/**
 * Shows the grid as communication does, filling the screen without
 * scrolling, with the grid's name and size above it. A card opens the sheet
 * that changes or deletes it; an empty cell opens the sheet that adds a card
 * there. Nothing is spoken while editing. Grid size and card positions stay fixed.
 */
export function EditorScreen({
  grid,
  activity,
  onDone,
  initialDraft,
}: EditorScreenProps) {
  const store = useLibraryStore();
  const [sheet, setSheet] = useState<EditorSheet | CardDraft | null>(
    initialDraft ?? null,
  );
  const editing =
    sheet?.kind === 'edit'
      ? grid.cards.find(card => card.id === sheet.cardId)
      : undefined;
  const close = () => setSheet(null);
  // A deleted card's sheet closes with the card: the store publishes the
  // change before it reports it saved.
  const stale = sheet?.kind === 'edit' && !editing;
  useEffect(() => {
    if (stale) {
      setSheet(null);
    }
  }, [stale]);
  const open = sheet !== null && !stale;

  // A sheet shows its own progress and problems.
  let status = null;
  if (!open && activity === 'checking') {
    status = <Notice tone="status" text={t('checkingSave')} />;
  } else if (!open && activity === 'saving') {
    status = <Notice tone="status" text={t('saving')} />;
  }

  return (
    <Screen testID="editor-screen">
      <View style={styles.bar}>
        <Button
          label={t('backToHome')}
          accessibilityHint={t('backToHomeHint')}
          onPress={onDone}
        />
        <View style={styles.heading}>
          <AppText variant="title" accessibilityRole="header">
            {grid.name}
          </AppText>
          <AppText variant="caption" tone="secondary">
            {t('gridSize')(grid.rows, grid.columns)}
          </AppText>
        </View>
      </View>
      <AppText variant="body" tone="secondary" style={styles.instructions}>
        {t('editorInstructions')}
      </AppText>
      {status ? <View style={styles.status}>{status}</View> : null}
      <CardGrid
        // A new grid starts with fresh measurements.
        key={grid.id}
        rows={grid.rows}
        columns={grid.columns}
        cards={grid.cards.map(card => ({
          key: card.id,
          row: card.row,
          column: card.column,
          label: card.label,
          image: store.imageSource(card.imageId),
        }))}
        onCardPress={cardId => setSheet({ kind: 'edit', cardId })}
        cardAccessibilityHint={t('editCardHint')}
        emptyCell={{
          name: (row, column) => t('emptyCellName')(row + 1, column + 1),
          hint: t('emptyCellHint'),
          text: t('emptyCellText'),
          onPress: (row, column) => setSheet({ kind: 'add', row, column }),
        }}
        // The labels are Italian; VoiceOver reads them so too.
        labelLanguage={SPEECH_LANGUAGE}
        testID="editor-grid"
      />
      {sheet?.kind === 'add' ? (
        <CardSheet
          mode="add"
          key={`${grid.id}:${sheet.row}:${sheet.column}`}
          draftImage={sheet && 'image' in sheet ? sheet.image : undefined}
          draftText={'text' in sheet ? sheet.text : undefined}
          gridId={grid.id}
          row={sheet.row}
          column={sheet.column}
          activity={activity}
          onClose={close}
        />
      ) : null}
      {editing ? (
        <CardSheet
          mode="edit"
          key={editing.id}
          draftImage={sheet && 'image' in sheet ? sheet.image : undefined}
          draftText={sheet && 'text' in sheet ? sheet.text : undefined}
          gridId={grid.id}
          card={editing}
          activity={activity}
          onClose={close}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heading: {
    flex: 1,
    minWidth: 0,
  },
  instructions: {
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  status: {
    marginBottom: spacing.sm,
  },
});
