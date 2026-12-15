/**
 * @format
 */

import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { useLibraryStore } from '../library/LibraryContext';
import type { MutationOutcome, StoreActivity } from '../library/libraryStore';
import {
  DEFAULT_NEW_GRID_COLUMNS,
  DEFAULT_NEW_GRID_ROWS,
  MAX_GRID_DIMENSION,
  MIN_GRID_DIMENSION,
} from '../library/limits';
import type { Grid, GridId } from '../library/types';
import { checkGridName } from '../library/validation';
import { Button } from '../ui/Button';
import { GridPreview } from '../ui/GridPreview';
import { Notice } from '../ui/Notice';
import { Sheet } from '../ui/Sheet';
import { Stepper } from '../ui/Stepper';
import { TextField } from '../ui/TextField';
import { spacing } from '../ui/tokens';
import { gridNameProblem } from './saveMessages';
import { type GridDraft, useSave } from './useSave';

type GridSheetProps = {
  draft?: GridDraft;
  activity: StoreActivity;
  onCancel: () => void;
} & (
  | {
      /** A new, empty grid; its size is chosen here (D2). */
      mode: 'create';
      onCreated: (gridId: GridId) => void;
    }
  | {
      /** A new name for a grid; its size never changes in M2A. */
      mode: 'rename';
      grid: Grid;
      onRenamed: () => void;
    }
);

/**
 * The sheet that creates a grid or renames one. The name is checked when it
 * is submitted, never cut; the sheet closes only once the store reports the
 * change saved, and keeps the draft otherwise.
 */
export function GridSheet(props: GridSheetProps) {
  const { t } = useI18n();
  const { activity, onCancel } = props;
  const store = useLibraryStore();
  const creating = props.mode === 'create';
  const initial = props.draft?.text ?? (creating ? '' : props.grid.name);
  const latest = useRef(initial);
  const size = props.draft?.kind === 'create' ? props.draft : undefined;
  const [dimensions, setDimensions] = useState({
    rows: size?.rows ?? DEFAULT_NEW_GRID_ROWS,
    columns: size?.columns ?? DEFAULT_NEW_GRID_COLUMNS,
  });
  const { rows, columns } = dimensions;
  const latestSize = useRef(dimensions);
  const changeSize = (axis: keyof typeof dimensions, value: number) => {
    latestSize.current = { ...latestSize.current, [axis]: value };
    setDimensions(latestSize.current);
  };
  const { pending, problem, setProblem, save, dismiss } = useSave(
    !!props.draft,
  );
  const checking = activity === 'checking';
  const busy = pending || checking;

  const submit = () => {
    const name = latest.current;
    const nameProblem = checkGridName(name);
    if (nameProblem) {
      setProblem({ field: true, text: gridNameProblem(t, nameProblem) });
      return;
    }
    if (props.mode === 'create') {
      const { onCreated } = props;
      const selected = latestSize.current;
      save(
        () => store.createGrid({ name, ...selected }),
        (outcome: MutationOutcome) => {
          if (outcome.status === 'saved' && outcome.createdId) {
            onCreated(outcome.createdId);
          }
        },
        { kind: 'create', text: name, ...selected },
      );
    } else {
      const { grid, onRenamed } = props;
      save(() => store.renameGrid(grid.id, name), onRenamed, {
        kind: 'rename',
        gridId: grid.id,
        text: name,
      });
    }
  };

  return (
    <Sheet
      title={creating ? t('newGridTitle') : t('renameGridTitle')}
      onRequestClose={() => {
        if (!busy) {
          dismiss(onCancel);
        }
      }}
      actions={
        <>
          <Button
            label={t('cancel')}
            disabled={busy}
            onPress={() => dismiss(onCancel)}
          />
          <Button
            label={creating ? t('createAction') : t('saveAction')}
            emphasis="primary"
            disabled={busy}
            onPress={submit}
          />
        </>
      }
    >
      <TextField
        label={t('gridNameField')}
        initialValue={initial}
        onChangeText={text => {
          latest.current = text;
          if (problem?.field) {
            setProblem(null);
          }
        }}
        editable={!busy}
        error={problem?.field ? problem.text : null}
      />
      {creating ? (
        <View style={styles.size}>
          <View style={styles.steppers}>
            <Stepper
              label={t('rowsField')}
              value={rows}
              valueText={t('rowsValue')(rows)}
              min={MIN_GRID_DIMENSION}
              max={MAX_GRID_DIMENSION}
              onChange={value => changeSize('rows', value)}
              decreaseLabel={t('fewerRows')}
              increaseLabel={t('moreRows')}
              disabled={busy}
            />
            <Stepper
              label={t('columnsField')}
              value={columns}
              valueText={t('columnsValue')(columns)}
              min={MIN_GRID_DIMENSION}
              max={MAX_GRID_DIMENSION}
              onChange={value => changeSize('columns', value)}
              decreaseLabel={t('fewerColumns')}
              increaseLabel={t('moreColumns')}
              disabled={busy}
            />
          </View>
          <View style={styles.preview}>
            <GridPreview rows={rows} columns={columns} cards={[]} />
          </View>
        </View>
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
  size: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.lg,
  },
  steppers: {
    gap: spacing.sm,
  },
  preview: {
    width: 180,
    height: 120,
  },
});
