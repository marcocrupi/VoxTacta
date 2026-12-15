/**
 * @format
 */

import { useRef } from 'react';
import { Alert } from 'react-native';
import { t } from '../i18n';
import { useLibraryStore } from '../library/LibraryContext';
import type { StoreActivity } from '../library/libraryStore';
import type { Card, GridId } from '../library/types';
import { checkCardLabel } from '../library/validation';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Sheet } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { cardLabelProblem } from './saveMessages';
import { useSave } from './useSave';

type CardSheetProps = {
  draftText?: string;
  gridId: GridId;
  activity: StoreActivity;
  onClose: () => void;
} & (
  | { mode: 'add'; row: number; column: number }
  | { mode: 'edit'; card: Card }
);

/**
 * The sheet that adds a card to an empty cell, or changes or deletes a card.
 * Letters, words and phrases are all one label (D4), shown and spoken as
 * written (D5). A card stays at its cell and keeps its identity: only its
 * label changes. Deleting asks for confirmation first (D11). The sheet
 * closes only once the store reports the change saved, and keeps the draft
 * otherwise.
 */
export function CardSheet(props: CardSheetProps) {
  const { gridId, activity, onClose } = props;
  const store = useLibraryStore();
  const editing = props.mode === 'edit';
  const position = editing
    ? { row: props.card.row, column: props.card.column }
    : { row: props.row, column: props.column };
  const initial = props.draftText ?? (editing ? props.card.label : '');
  const latest = useRef(initial);
  const { pending, problem, setProblem, save, dismiss } = useSave(
    props.draftText !== undefined,
  );
  const checking = activity === 'checking';
  const busy = pending || checking;

  const submit = () => {
    const label = latest.current;
    const labelProblem = checkCardLabel(label);
    if (labelProblem) {
      setProblem({ field: true, text: cardLabelProblem(labelProblem) });
      return;
    }
    save(
      () =>
        props.mode === 'edit'
          ? store.editCard(gridId, props.card.id, label)
          : store.addCard(gridId, { ...position, label }),
      onClose,
      props.mode === 'edit'
        ? { kind: 'edit', gridId, cardId: props.card.id, text: label }
        : { kind: 'add', gridId, ...position, text: label },
    );
  };

  const confirmDelete = () => {
    if (props.mode !== 'edit') {
      return;
    }
    const { card } = props;
    Alert.alert(t('deleteCardTitle'), t('deleteCardBody')(card.label), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('deleteAction'),
        style: 'destructive',
        onPress: () => {
          save(() => store.deleteCard(gridId, card.id), onClose, {
            kind: 'edit',
            gridId,
            cardId: card.id,
            text: latest.current,
          });
        },
      },
    ]);
  };

  return (
    <Sheet
      title={editing ? t('editCardTitle') : t('newCardTitle')}
      subtitle={t('cellPosition')(position.row + 1, position.column + 1)}
      onRequestClose={() => {
        if (!busy) {
          dismiss(onClose);
        }
      }}
      actions={
        <>
          {editing ? (
            <Button
              label={t('deleteCardAction')}
              tone="destructive"
              disabled={busy}
              onPress={confirmDelete}
            />
          ) : null}
          <Button
            label={t('cancel')}
            disabled={busy}
            onPress={() => dismiss(onClose)}
          />
          <Button
            label={editing ? t('saveAction') : t('addAction')}
            emphasis="primary"
            disabled={busy}
            onPress={submit}
          />
        </>
      }
    >
      <TextField
        label={t('cardLabelField')}
        initialValue={initial}
        onChangeText={text => {
          latest.current = text;
          if (problem?.field) {
            setProblem(null);
          }
        }}
        multiline
        editable={!busy}
        error={problem?.field ? problem.text : null}
      />
      <AppText variant="caption" tone="secondary">
        {t('cardLabelHelp')}
      </AppText>
      {checking ? (
        <Notice tone="status" text={t('checkingSave')} />
      ) : pending ? (
        <Notice tone="status" text={t('saving')} />
      ) : problem && !problem.field ? (
        <Notice tone="error" text={problem.text} />
      ) : null}
    </Sheet>
  );
}
