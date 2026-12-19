import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { useLibraryStore, useLibrarySnapshot } from '../library/LibraryContext';
import {
  counts,
  type BackupPreview,
  type BackupResult,
} from '../library/backup';
import { useSpeechController } from '../speech/SpeechContext';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Sheet } from '../ui/Sheet';
import { spacing } from '../ui/tokens';
import { Block, InfoRow } from './SettingsSection';

export function BackupSection({
  busy,
  onBegin,
}: {
  busy: boolean;
  onBegin: () => void;
}) {
  const store = useLibraryStore();
  const snapshot = useLibrarySnapshot();
  const speech = useSpeechController();
  const { t, locale } = useI18n();
  const [last, setLast] = useState<number | null>(null);
  const [preview, setPreview] = useState<BackupPreview>();
  const [result, setResult] = useState<BackupResult>();
  const active = useRef(false);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    let current = true;
    store.lastExport().then(value => {
      if (current) setLast(value);
    });
    return () => {
      current = false;
    };
  }, [store, result]);
  if (snapshot.status !== 'ready') return null;
  function date(value: string | number) {
    return new Date(value).toLocaleString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  function summary({ grids, cards, images }: ReturnType<typeof counts>) {
    return t('backupCounts')(grids, cards, images);
  }
  async function run(action: 'export' | 'open' | 'confirm' | 'cancel') {
    if (active.current || (!preview && busy)) return;
    active.current = true;
    onBegin();
    setWorking(true);
    setResult(undefined);
    speech.leaveScreen();
    try {
      const outcome = preview
        ? await store.finishBackup(preview, action === 'confirm')
        : action === 'export'
        ? await store.exportBackup()
        : await store.previewBackup();
      if (typeof outcome === 'string') {
        setPreview(undefined);
        setResult(outcome);
      } else setPreview(outcome);
    } finally {
      active.current = false;
      setWorking(false);
    }
  }
  const current = summary(counts(snapshot.document));
  const cancel = () => run('cancel');
  return (
    <Block>
      <InfoRow
        label={t('lastExport')}
        value={last ? date(last) : t('noExport')}
      />
      <InfoRow label={t('libraryContents')} value={current} />
      <AppText variant="body" tone="secondary">
        {t('backupPrivacy')}
      </AppText>
      {working && !preview && <Notice tone="status" text={t('backupBusy')} />}
      {result === 'exported' && (
        <Notice tone="status" text={t('backupExported')} />
      )}
      {result === 'restored' && (
        <Notice tone="status" text={t('backupRestored')} />
      )}
      {result === 'failed' && <Notice tone="error" text={t('backupFailed')} />}
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            large
            label={t('createBackup')}
            onPress={() => run('export')}
            disabled={busy || working}
          />
        </View>
        <View style={styles.action}>
          <Button
            large
            label={t('restoreBackup')}
            onPress={() => run('open')}
            disabled={busy || working}
          />
        </View>
      </View>
      {preview && (
        <Sheet
          title={t('restoreBackup')}
          onRequestClose={cancel}
          actions={
            <>
              <Button label={t('cancel')} disabled={working} onPress={cancel} />
              <Button
                label={t('replaceAll')}
                tone="destructive"
                disabled={working}
                onPress={() => run('confirm')}
              />
            </>
          }
        >
          <AppText variant="title" accessibilityRole="header">
            {t('currentLibrary')}
          </AppText>
          <AppText variant="body">{current}</AppText>
          <AppText variant="title" accessibilityRole="header">
            {t('backupFrom')} · {date(preview.createdAt)}
          </AppText>
          <AppText variant="body">{summary(preview)}</AppText>
          <AppText variant="body">{t('replaceWarning')}</AppText>
          {working && <Notice tone="status" text={t('backupBusy')} />}
        </Sheet>
      )}
    </Block>
  );
}
const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  // Equal halves side by side; each takes the full width when they wrap.
  action: { flexGrow: 1, flexBasis: 240 },
});
