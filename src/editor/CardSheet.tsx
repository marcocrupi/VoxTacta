/**
 * @format
 */

import { useRef, useState } from 'react';
import { Alert, Keyboard, StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { useLibraryStore } from '../library/LibraryContext';
import type { StoreActivity } from '../library/libraryStore';
import type { ImageSource } from '../library/LibraryFiles';
import type { Card, GridId, ImageAssetV1 } from '../library/types';
import { checkCardLabel } from '../library/validation';
import { AppText } from '../ui/AppText';
import { CardImage } from '../ui/CardImage';
import { spacing } from '../ui/tokens';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Sheet } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { cardLabelProblem } from './saveMessages';
import { useSave } from './useSave';

type CardSheetProps = {
  draftText?: string;
  draftImage?: ImageAssetV1 | null;
  gridId: GridId;
  activity: StoreActivity;
  onClose: () => void;
} & (
  | { mode: 'add'; row: number; column: number }
  | { mode: 'edit'; card: Card; onMove: () => void }
);

/**
 * Adds, changes or deletes a card. Sposta leaves a clean sheet to choose
 * a destination in the editor.
 * Letters, words and phrases are all one label (D4), shown and spoken as
 * written (D5). A card stays at its cell and keeps its identity: its label
 * and image are saved together. Deleting asks for confirmation first (D11). The sheet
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
  const [changed, setChanged] = useState(
    editing && initial !== props.card.label,
  );
  const { pending, problem, setProblem, save, dismiss, isLocked } = useSave(
    props.draftText !== undefined,
  );
  const checking = activity === 'checking';
  const [image, setImage] = useState(props.draftImage);
  const latestImage = useRef(image);
  const importing = useRef(false);
  const [picking, setPicking] = useState(false);
  const [importFailed, setImportFailed] = useState(false);
  const busy = pending || checking || picking;
  const dirty = changed || image !== undefined;
  const source = store.imageSource(
    image === undefined ? (editing ? props.card.imageId : null) : image,
  );

  function changeImage(value: ImageAssetV1 | null) {
    latestImage.current = value;
    setImage(value);
    setImportFailed(false);
  }

  async function pick(from: ImageSource) {
    if (importing.current || isLocked() || checking) {
      return;
    }
    importing.current = true;
    Keyboard.dismiss();
    setPicking(true);
    setImportFailed(false);
    const result = await store.importImage(from);
    if (isLocked()) {
      return;
    }
    if (result.kind === 'imported') {
      changeImage(result.asset);
    } else if (result.kind === 'failed') {
      setImportFailed(true);
    }
    importing.current = false;
    setPicking(false);
  }

  const submit = () => {
    if (importing.current || isLocked()) {
      return;
    }
    const label = latest.current;
    const asset = latestImage.current;
    const labelProblem = checkCardLabel(label);
    if (labelProblem) {
      setProblem({ field: true, text: cardLabelProblem(labelProblem) });
      return;
    }
    save(
      () =>
        props.mode === 'edit'
          ? store.editCard(gridId, props.card.id, label, asset)
          : store.addCard(gridId, { ...position, label, image: asset }),
      onClose,
      props.mode === 'edit'
        ? {
            kind: 'edit',
            gridId,
            cardId: props.card.id,
            text: label,
            image: asset,
          }
        : { kind: 'add', gridId, ...position, text: label, image: asset },
    );
  };

  const confirmDelete = () => {
    if (importing.current || isLocked() || props.mode !== 'edit') {
      return;
    }
    const { card } = props;
    Alert.alert(t('deleteCardTitle'), t('deleteCardBody')(card.label), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('deleteAction'),
        style: 'destructive',
        onPress: () => {
          if (importing.current) {
            return;
          }
          save(() => store.deleteCard(gridId, card.id), onClose, {
            kind: 'edit',
            gridId,
            cardId: card.id,
            text: latest.current,
            image: latestImage.current,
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
              label={t('moveAction')}
              accessibilityHint={t(dirty ? 'moveDirty' : 'moveHint')}
              disabled={busy || dirty || activity !== 'idle'}
              onPress={() => {
                if (
                  !importing.current &&
                  activity === 'idle' &&
                  latest.current === props.card.label &&
                  latestImage.current === undefined
                ) {
                  dismiss(props.onMove);
                }
              }}
            />
          ) : null}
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
      <View style={styles.section}>
        <TextField
          label={t('cardLabelField')}
          initialValue={initial}
          onChangeText={text => {
            latest.current = text;
            setChanged(editing && text !== props.card.label);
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
      </View>
      <View style={styles.section}>
        {source ? (
          <View style={styles.preview}>
            <CardImage
              testID="card-image-preview"
              source={source}
              preview={{
                label: t('imagePreview'),
                unavailable: t('imageMissing'),
              }}
            />
          </View>
        ) : null}
        <AppText variant="body">
          {t(source ? 'imageReplace' : 'imageAdd')}
        </AppText>
        <View style={styles.actions}>
          <Button
            label={t('imagePhotos')}
            accessibilityHint={t(source ? 'imageReplace' : 'imageAdd')}
            disabled={busy}
            onPress={() => pick('photos')}
          />
          <Button
            label={t('imageFiles')}
            accessibilityHint={t(source ? 'imageReplace' : 'imageAdd')}
            disabled={busy}
            onPress={() => pick('files')}
          />
          {source ? (
            <Button
              label={t('imageRemove')}
              disabled={busy}
              onPress={() => {
                if (!importing.current && !isLocked()) {
                  changeImage(null);
                }
              }}
            />
          ) : null}
        </View>
        {picking ? (
          <Notice tone="status" text={t('imageLoading')} />
        ) : importFailed ? (
          <Notice tone="error" text={t('imageError')} />
        ) : null}
      </View>
      {editing && dirty ? (
        <AppText variant="caption" tone="secondary">
          {t('moveDirty')}
        </AppText>
      ) : null}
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

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  preview: { height: 96, alignSelf: 'stretch' },
});
