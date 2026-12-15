/**
 * Screen selection (docs/ARCHITECTURE.md#runtime-flows-recommended): by the
 * library's load state, then, once it is ready, by the navigation state,
 * which the app root owns. No navigation library (ADR-0002).
 *
 * @format
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CommunicationScreen } from '../communicate/CommunicationScreen';
import { EditorScreen } from '../editor/EditorScreen';
import { RememberDraft, type Draft } from '../editor/useSave';
import { HomeScreen } from '../editor/HomeScreen';
import { t } from '../i18n';
import { useLibrarySnapshot, useLibraryStore } from '../library/LibraryContext';
import type { StoreActivity } from '../library/libraryStore';
import type { GridId, LibraryDocument } from '../library/types';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { LibraryProblemScreen } from './LibraryProblemScreen';

/** Where the user is. Grids are named by identity, never by name. */
type Route =
  | { screen: 'home' }
  | { screen: 'communicate'; gridId: GridId }
  | { screen: 'edit'; gridId: GridId };

const HOME: Route = { screen: 'home' };

export function LibraryScreens() {
  const snapshot = useLibrarySnapshot();
  const [draft, remember] = useState<Draft | null>(null);
  // Only a new ready screen consumes this handoff. Its sheet owns the
  // restored form from then on, including subsequent edits and cancellation.
  const ready = snapshot.status === 'ready';
  useEffect(() => {
    if (ready) {
      remember(null);
    }
  }, [ready]);
  switch (snapshot.status) {
    case 'loading':
      return <LoadingScreen />;
    case 'ready':
      return (
        <RememberDraft.Provider value={remember}>
          <ReadyScreens
            initialDraft={snapshot.resumeDraft ? draft : null}
            document={snapshot.document}
            activity={snapshot.activity}
          />
        </RememberDraft.Provider>
      );
    default:
      return <LibraryProblemScreen snapshot={snapshot} draft={draft} />;
  }
}

/** While the stored documents are read: no grid and no action yet. */
function LoadingScreen() {
  return (
    <Screen testID="loading-screen">
      <View style={styles.center}>
        <AppText variant="body" tone="secondary">
          {t('libraryLoading')}
        </AppText>
      </View>
    </Screen>
  );
}

type ReadyScreensProps = {
  initialDraft: Draft | null;
  document: LibraryDocument;
  activity: StoreActivity;
};

/**
 * Home first. A grid opened for communication or editing is shown while it
 * exists; if it is gone, Home is shown. Leaving communication unmounts its
 * screen, which cancels pending or active speech (S-1, S-6). Navigation starts
 * from Home unless a confirmed unapplied edit can resume.
 */
function ReadyScreens({ document, activity, initialDraft }: ReadyScreensProps) {
  const store = useLibraryStore();
  const cardDraft =
    initialDraft?.kind === 'add' ||
    initialDraft?.kind === 'edit' ||
    initialDraft?.kind === 'move'
      ? initialDraft
      : undefined;
  const gridDraft =
    initialDraft?.kind === 'rename' || initialDraft?.kind === 'create'
      ? initialDraft
      : undefined;
  const [route, setRoute] = useState<Route>(
    cardDraft ? { screen: 'edit', gridId: cardDraft.gridId } : HOME,
  );
  const grid =
    route.screen === 'home'
      ? undefined
      : document.grids.find(candidate => candidate.id === route.gridId);
  const lost = route.screen !== 'home' && !grid;
  useEffect(() => {
    if (lost) {
      setRoute(HOME);
    }
  }, [lost]);
  const goHome = () => setRoute(HOME);
  const communicate = (gridId: GridId) =>
    setRoute({ screen: 'communicate', gridId });
  const edit = (gridId: GridId) => setRoute({ screen: 'edit', gridId });

  if (grid && route.screen === 'communicate') {
    return (
      <CommunicationScreen
        grid={{
          id: grid.id,
          rows: grid.rows,
          columns: grid.columns,
          cards: grid.cards.map(card => ({
            key: card.id,
            row: card.row,
            column: card.column,
            label: card.label,
            image: store.imageSource(card.imageId),
          })),
        }}
        controls={
          <>
            <Button
              label={t('backToHome')}
              accessibilityHint={t('backToHomeHint')}
              onPress={goHome}
            />
            <View style={styles.edit}>
              <Button
                label={t('editAction')}
                icon={require('../ui/icons/pencil.png')}
                accessibilityHint={t('editGridHint')}
                onPress={() => edit(grid.id)}
              />
            </View>
          </>
        }
      />
    );
  }
  if (grid && route.screen === 'edit') {
    return (
      <EditorScreen
        key={grid.id}
        initialDraft={cardDraft}
        grid={grid}
        activity={activity}
        onHome={goHome}
        onDone={() => communicate(grid.id)}
      />
    );
  }
  return (
    <HomeScreen
      initialDraft={gridDraft}
      document={document}
      activity={activity}
      onOpenGrid={communicate}
      onEditGrid={edit}
    />
  );
}

const styles = StyleSheet.create({
  edit: { marginLeft: 'auto', maxWidth: '100%' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
