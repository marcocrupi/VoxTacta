/**
 * The grid editor: edit a single card or choose a destination in this grid.
 *
 * @format
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { useLibraryStore } from '../library/LibraryContext';
import type { StoreActivity } from '../library/libraryStore';
import { moveProblem } from '../library/operations';
import type { Card, CardId, Grid } from '../library/types';
import { SPEECH_LANGUAGE } from '../speech/speechController';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { CardGrid } from '../ui/CardGrid';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { spacing } from '../ui/tokens';
import { useSave, type CardDraft, type MoveDraft } from './useSave';
import { CardSheet } from './CardSheet';

type EditorScreenProps = {
  initialDraft?: CardDraft | MoveDraft;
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
 * there. Nothing is spoken while editing. Only an explicit move changes cells.
 */
export function EditorScreen({
  grid,
  activity,
  onDone,
  initialDraft,
}: EditorScreenProps) {
  const store = useLibraryStore();
  const [sheet, setSheet] = useState<EditorSheet | CardDraft | null>(
    initialDraft?.kind === 'move' ? null : initialDraft ?? null,
  );
  const [moving, setMoving] = useState<Card | null>(
    initialDraft?.kind === 'move' ? initialDraft.source : null,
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

  if (moving) {
    return (
      <MoveGrid
        grid={grid}
        activity={activity}
        source={moving}
        resumed={initialDraft?.kind === 'move' ? initialDraft : undefined}
        onCancel={() => setMoving(null)}
        onDone={onDone}
      />
    );
  }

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
          onMove={() => {
            close();
            setMoving(editing);
          }}
          activity={activity}
          onClose={close}
        />
      ) : null}
    </Screen>
  );
}

/** One mounted selection owns one submission lock, including cancellation. */
function MoveGrid({
  grid,
  activity,
  source,
  resumed,
  onCancel,
  onDone,
}: {
  grid: Grid;
  activity: StoreActivity;
  source: Card;
  resumed?: MoveDraft;
  onCancel: () => void;
  onDone: () => void;
}) {
  const store = useLibraryStore();
  const { save, dismiss, pending, problem, isLocked } = useSave(!!resumed);
  const [attempt, setAttempt] = useState(resumed);
  const busy = pending || activity !== 'idle';
  const blocked = busy || !!attempt;
  const conflict = problem && attempt && moveProblem(grid, attempt);

  function submit(draft: MoveDraft) {
    if (busy || isLocked()) {
      return;
    }
    setAttempt(draft);
    save(() => store.moveCard(draft), onCancel, draft);
  }

  function choose(row: number, column: number, destination: Card | null) {
    if (blocked) {
      return;
    }
    const action = destination
      ? t('moveSwap')(destination.label, row + 1, column + 1)
      : t('moveEmpty')(row + 1, column + 1);
    submit({
      kind: 'move',
      gridId: grid.id,
      source,
      row,
      column,
      destination,
      text: t('moveSummary')(
        source.label,
        source.row + 1,
        source.column + 1,
        action,
      ),
    });
  }

  return (
    <Screen testID="editor-screen">
      <View style={[styles.bar, styles.moveBar]}>
        <Button
          label={t('backToHome')}
          disabled={busy}
          onPress={() => dismiss(onDone)}
        />
        <Button
          label={t('cancel')}
          disabled={busy}
          onPress={() => dismiss(onCancel)}
        />
        {attempt && problem && !conflict && !busy ? (
          <Button
            label={t('retry')}
            accessibilityHint={attempt.text}
            onPress={() => submit(attempt)}
          />
        ) : null}
      </View>
      {busy ? (
        <Notice
          tone="status"
          text={t(activity === 'checking' ? 'checkingSave' : 'saving')}
        />
      ) : conflict ? (
        <Notice tone="error" text={t('saveConflict')} />
      ) : problem && attempt ? (
        <>
          <Notice tone="error" text={problem.text} />
          <AppText variant="body" style={styles.instructions}>
            {t('cellPosition')(attempt.row + 1, attempt.column + 1)}
          </AppText>
        </>
      ) : (
        <AppText variant="body" style={styles.instructions}>
          {t('moveInstructions')}
        </AppText>
      )}
      <CardGrid
        rows={grid.rows}
        columns={grid.columns}
        cards={grid.cards.map(card => ({
          key: card.id,
          row: card.row,
          column: card.column,
          label: card.label,
          image: store.imageSource(card.imageId),
          selected: card.id === source.id,
          disabled: card.id === source.id ? busy : blocked,
          accessibilityLabel: t(
            card.id === source.id ? 'moveSource' : 'moveSwap',
          )(card.label, card.row + 1, card.column + 1),
        }))}
        onCardPress={id => {
          if (id === source.id) {
            dismiss(onCancel);
            return;
          }
          const target = grid.cards.find(card => card.id === id);
          if (target) {
            choose(target.row, target.column, target);
          }
        }}
        emptyCell={{
          name: (row, column) => t('moveEmpty')(row + 1, column + 1),
          text: t('moveHere'),
          disabled: blocked,
          onPress: (row, column) => choose(row, column, null),
        }}
        labelLanguage={SPEECH_LANGUAGE}
        testID="editor-grid"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  moveBar: {
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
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
