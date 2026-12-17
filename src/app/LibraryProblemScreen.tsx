/**
 * The screens for stored data that cannot be used as is (D10, D11,
 * docs/DATA_MODEL.md#reading): the starter grid could not be saved, the
 * stored data needs recovery, or it comes from a newer version.
 *
 * @format
 */

import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import type { Draft } from '../editor/useSave';
import { useI18n } from '../i18n';
import { useLibraryStore } from '../library/LibraryContext';
import type { LibraryProblem, LibrarySnapshot } from '../library/libraryStore';
import { AppText } from '../ui/AppText';
import { Button, StartButton } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { spacing } from '../ui/tokens';

type ProblemSnapshot = Extract<
  LibrarySnapshot,
  { status: 'starterFailed' | 'recoveryRequired' | 'unsupported' }
>;

/** What was found, in the order the screen tells it. */
function recoveryBody(
  t: ReturnType<typeof useI18n>['t'],
  problem: LibraryProblem,
  canRestore: boolean,
  conflict: boolean,
): string[] {
  const lines: string[] = [];
  if (
    problem.current === 'UNSUPPORTED_VERSION' ||
    problem.recovery === 'UNSUPPORTED_VERSION'
  ) {
    lines.push(t('unsupportedTitle'));
  } else if (
    problem.current === 'UNREADABLE' ||
    problem.recovery === 'UNREADABLE'
  ) {
    if (problem.cause === 'load') {
      lines.push(t('recoveryBodyDamaged'));
    }
    lines.push(t('versionUnknown'));
  } else if (problem.current === 'VALID') {
    lines.push(t(conflict ? 'draftConflict' : 'inconsistentFiles'));
  } else if (problem.current === 'MISSING' && problem.recovery === 'MISSING') {
    lines.push(
      problem.store === 'ASSETS'
        ? t('recoveryBodyMissingWithData')
        : t('recoveryBodyMissingUnknown'),
    );
  } else if (problem.current === 'MISSING') {
    lines.push(t('recoveryBodyMissingCurrent'));
  } else {
    lines.push(t('recoveryBodyDamaged'));
  }
  if (problem.cause === 'reconciliation') {
    lines.push(t('recoveryBodyUnconfirmedChange'));
  }
  lines.push(t('recoveryBodyPolicy'));
  if (canRestore) {
    lines.push(t('recoveryBodyCanRestore'));
  }
  return lines;
}

/**
 * Tells what was found and offers only what is safe: reading the documents
 * again, and, when the recovery copy is valid, restoring it after an
 * explicit confirmation. The damaged file is kept by the store, never
 * deleted. Nothing is reset or recreated on its own.
 */
export function LibraryProblemScreen({
  snapshot,
  draft,
  onStart,
}: {
  snapshot: ProblemSnapshot;
  draft: Draft | null;
  onStart: () => void;
}) {
  const { t } = useI18n();
  const store = useLibraryStore();
  const [restoreProblem, setRestoreProblem] = useState<string | null>(null);
  const restoring =
    snapshot.status === 'recoveryRequired' && snapshot.activity === 'restoring';

  let title: string;
  let body: string[];
  switch (snapshot.status) {
    case 'starterFailed':
      title = t('starterFailedTitle');
      body = [t('starterFailedBody')];
      break;
    case 'unsupported':
      title = t('unsupportedTitle');
      body = [t('unsupportedBody')];
      break;
    case 'recoveryRequired':
      title = t('recoveryTitle');
      body = recoveryBody(
        t,
        snapshot.problem,
        snapshot.canRestore,
        !!snapshot.conflict,
      );
      break;
  }
  const restoreNotice =
    snapshot.status === 'recoveryRequired' &&
    (snapshot.problem.cause === 'restoreUnconfirmed' ||
      snapshot.problem.cause === 'restoreFailed')
      ? t(snapshot.problem.cause)
      : restoreProblem;
  const canRestore =
    snapshot.status === 'recoveryRequired' && snapshot.canRestore;

  const retry = () => {
    setRestoreProblem(null);
    // The store shows the result: loading, then the state it finds.
    store.retry().catch(() => {});
  };

  const confirmRestore = () => {
    Alert.alert(
      t('restoreConfirmTitle'),
      t('restoreConfirmBody'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('restoreConfirmAction'),
          onPress: () => {
            setRestoreProblem(null);
            store.restoreFromRecovery().then(
              outcome => {
                if (outcome === 'unavailable') {
                  setRestoreProblem(t('restoreUnavailable'));
                }
              },
              () => setRestoreProblem(t('restoreUnconfirmed')),
            );
          },
        },
      ],
      Platform.OS === 'android' ? { cancelable: true } : undefined,
    );
  };

  return (
    <Screen testID="library-problem-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.back}>
          <StartButton
            label={t('start')}
            onPress={onStart}
            disabled={restoring}
          />
        </View>
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
        {body.map(line => (
          <AppText key={line} variant="body">
            {line}
          </AppText>
        ))}
        {draft ? (
          <View>
            <AppText variant="caption">{t('heldDraft')}</AppText>
            <AppText variant="body" selectable>
              {draft.text}
            </AppText>
          </View>
        ) : null}
        {restoring ? (
          <Notice tone="status" text={t('restoreInProgress')} />
        ) : restoreNotice ? (
          <Notice tone="error" text={restoreNotice} />
        ) : null}
        <View style={styles.actions}>
          <Button
            label={t('retry')}
            emphasis={canRestore ? 'secondary' : 'primary'}
            disabled={restoring}
            onPress={retry}
          />
          {snapshot.status === 'recoveryRequired' && snapshot.conflict ? (
            <Button
              label={draft ? t('discardDraft') : t('openStored')}
              onPress={() => store.acceptStoredLibrary()}
            />
          ) : null}
          {canRestore ? (
            <Button
              label={t('restoreAction')}
              emphasis="primary"
              disabled={restoring}
              onPress={confirmRestore}
            />
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start' },
  content: {
    maxWidth: 720,
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
