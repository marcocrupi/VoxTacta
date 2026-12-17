/**
 * Home, "Le mie griglie": the grid list, where grids are opened for
 * communication or editing, created, renamed and deleted.
 *
 * @format
 */

import { useRef, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useI18n } from '../i18n';
import { useLibraryStore } from '../library/LibraryContext';
import type { StoreActivity } from '../library/libraryStore';
import type { Grid, GridId, LibraryDocument } from '../library/types';
import { AppText } from '../ui/AppText';
import { Button, StartButton } from '../ui/Button';
import { GridPreview } from '../ui/GridPreview';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { useTheme } from '../ui/theme';
import { radius, spacing } from '../ui/tokens';
import { GridSheet } from './GridSheet';
import { type GridDraft, useSave } from './useSave';

type HomeScreenProps = {
  initialDraft?: GridDraft;
  document: LibraryDocument;
  activity: StoreActivity;
  onStart: () => void;
  onOpenGrid: (gridId: GridId) => void;
  onEditGrid: (gridId: GridId) => void;
};

type HomeSheet = { kind: 'create' } | { kind: 'rename'; gridId: GridId };

/** Narrowest tile; the list has as many columns as fit, up to four. */
const MIN_TILE_WIDTH = 300;
const MAX_TILE_COLUMNS = 4;
const TILE_GAP = spacing.lg;

/**
 * Lists every grid in creation order (D3), each with a decorative preview,
 * its name in full, its size and its number of cards. Names may repeat: each
 * tile acts on its own grid. Pressing a tile opens the grid for
 * communication; its buttons edit, rename or delete it, deletion only after
 * confirmation (D11). With no grid, the list says so: no grid is created on
 * its own. The list scrolls; a communication grid never does.
 */
export function HomeScreen({
  document,
  initialDraft,
  activity,
  onStart,
  onOpenGrid,
  onEditGrid,
}: HomeScreenProps) {
  const { t } = useI18n();
  const store = useLibraryStore();
  const [sheet, setSheet] = useState<HomeSheet | GridDraft | null>(
    initialDraft ?? null,
  );
  const [listWidth, setListWidth] = useState(0);
  const deletion = useSave();
  // A deletion can replace Home with recovery. Do not start a second
  // editing session in the meantime, even before disabled is committed.
  const busy = deletion.pending || activity !== 'idle';
  const intent = useRef(0);
  const whenIdle = (action: () => void) => () => {
    if (!busy && !deletion.isLocked()) {
      intent.current += 1;
      action();
    }
  };

  const renaming =
    sheet?.kind === 'rename'
      ? document.grids.find(grid => grid.id === sheet.gridId)
      : undefined;

  const confirmDelete = (grid: Grid) => {
    const confirmation = intent.current;
    Alert.alert(
      t('deleteGridTitle')(grid.name),
      t('deleteGridBody'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('deleteAction'),
          style: 'destructive',
          onPress: () => {
            if (confirmation !== intent.current) {
              return;
            }
            intent.current += 1;
            deletion.save(
              () => store.deleteGrid(grid.id),
              () => {},
            );
          },
        },
      ],
      Platform.OS === 'android' ? { cancelable: true } : undefined,
    );
  };

  const columns =
    listWidth > 0
      ? Math.max(
          1,
          Math.min(
            MAX_TILE_COLUMNS,
            Math.floor((listWidth + TILE_GAP) / (MIN_TILE_WIDTH + TILE_GAP)),
          ),
        )
      : 1;
  const tileWidth =
    listWidth > 0
      ? (listWidth - TILE_GAP * (columns - 1)) / columns
      : undefined;
  const onListLayout = (event: LayoutChangeEvent) => {
    setListWidth(event.nativeEvent.layout.width);
  };

  // A sheet shows its own progress and problems.
  const open = sheet?.kind === 'create' || renaming !== undefined;
  let status = null;
  if (!open) {
    if (activity === 'checking') {
      status = <Notice tone="status" text={t('checkingSave')} />;
    } else if (deletion.pending) {
      status = <Notice tone="status" text={t('saving')} />;
    } else if (deletion.problem) {
      status = <Notice tone="error" text={deletion.problem.text} />;
    }
  }

  return (
    <Screen testID="home-screen">
      <View style={styles.bar}>
        <StartButton
          label={t('start')}
          disabled={busy || open}
          onPress={whenIdle(onStart)}
        />
        <AppText
          variant="title"
          accessibilityRole="header"
          style={styles.title}
        >
          {t('homeTitle')}
        </AppText>
        <Button
          label={t('newGrid')}
          emphasis="primary"
          disabled={busy}
          onPress={whenIdle(() => setSheet({ kind: 'create' }))}
        />
      </View>
      {status ? <View style={styles.status}>{status}</View> : null}
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onLayout={onListLayout}
      >
        {document.grids.length === 0 ? (
          <View style={styles.empty}>
            <AppText variant="title">{t('homeEmptyTitle')}</AppText>
            <AppText variant="body" tone="secondary">
              {t('homeEmptyBody')}
            </AppText>
          </View>
        ) : (
          <View style={styles.tiles}>
            {document.grids.map(grid => (
              <GridTile
                key={grid.id}
                grid={grid}
                width={tileWidth}
                disabled={busy}
                onOpen={whenIdle(() => onOpenGrid(grid.id))}
                onEdit={whenIdle(() => onEditGrid(grid.id))}
                onRename={whenIdle(() =>
                  setSheet({ kind: 'rename', gridId: grid.id }),
                )}
                onDelete={whenIdle(() => confirmDelete(grid))}
              />
            ))}
          </View>
        )}
      </ScrollView>
      {sheet?.kind === 'create' ? (
        <GridSheet
          mode="create"
          draft={'text' in sheet ? sheet : undefined}
          activity={activity}
          onCancel={() => setSheet(null)}
          onCreated={gridId => {
            setSheet(null);
            onEditGrid(gridId);
          }}
        />
      ) : null}
      {renaming ? (
        <GridSheet
          mode="rename"
          key={renaming.id}
          draft={sheet && 'text' in sheet ? sheet : undefined}
          grid={renaming}
          activity={activity}
          onCancel={() => setSheet(null)}
          onRenamed={() => setSheet(null)}
        />
      ) : null}
    </Screen>
  );
}

type GridTileProps = {
  grid: Grid;
  width: number | undefined;
  disabled: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onRename: () => void;
  onDelete: () => void;
};

/**
 * One grid of the list: one button that opens it, named by its name, size
 * and number of cards, then the buttons that edit, rename and delete it,
 * named with the grid's name.
 */
function GridTile({
  grid,
  width,
  disabled,
  onOpen,
  onEdit,
  onRename,
  onDelete,
}: GridTileProps) {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const store = useLibraryStore();
  const size = t('gridSize')(grid.rows, grid.columns);
  const count = t('cardCount')(grid.cards.length);
  // Reserve a picture, one thumbnail line and cell spacing even at six rows.
  const height = grid.cards.some(card => card.imageId !== null)
    ? Math.max(150, grid.rows * 40)
    : 150;

  return (
    <View
      style={[
        styles.tile,
        width === undefined ? styles.fullWidth : { width },
        { backgroundColor: colors.app.surface, borderColor: colors.app.border },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${grid.name}, ${size}, ${count}`}
        accessibilityLanguage={locale}
        accessibilityHint={t('openGridHint')}
        disabled={disabled}
        accessibilityState={{ disabled }}
        onPress={onOpen}
        style={({ pressed }) => [
          styles.open,
          pressed ? { backgroundColor: colors.app.accentPressed } : null,
        ]}
      >
        <View style={{ height }}>
          <GridPreview
            rows={grid.rows}
            columns={grid.columns}
            cards={grid.cards.map(card => ({
              key: card.id,
              row: card.row,
              column: card.column,
              label: card.label,
              image: store.imageSource(card.imageId),
            }))}
            testID={`grid-preview-${grid.id}`}
          />
        </View>
        <AppText variant="body" style={styles.name}>
          {grid.name}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {`${size} · ${count}`}
        </AppText>
      </Pressable>
      <View style={styles.actions}>
        <Button
          label={t('editAction')}
          accessibilityLabel={t('editGridName')(grid.name)}
          disabled={disabled}
          onPress={onEdit}
        />
        <Button
          label={t('renameAction')}
          accessibilityLabel={t('renameGridName')(grid.name)}
          disabled={disabled}
          onPress={onRename}
        />
        <Button
          label={t('deleteAction')}
          accessibilityLabel={t('deleteGridName')(grid.name)}
          tone="destructive"
          disabled={disabled}
          onPress={onDelete}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  title: {
    flex: 1,
    minWidth: 200,
  },
  status: {
    marginBottom: spacing.md,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: spacing.lg,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xl,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TILE_GAP,
  },
  tile: {
    borderWidth: 2,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  fullWidth: {
    alignSelf: 'stretch',
    width: '100%',
  },
  open: {
    padding: spacing.md,
    gap: spacing.xs,
  },
  name: {
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
});
