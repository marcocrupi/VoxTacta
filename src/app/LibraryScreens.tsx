/**
 * The library's load state only selects a screen inside the grids section.
 * The keyboard remains available throughout loading and recovery.
 *
 * @format
 */

import type { AdaptiveStore } from '../library/adaptiveStore';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type SetStateAction,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { CommunicationScreen } from '../communicate/CommunicationScreen';
import { KeyboardScreen } from '../communicate/KeyboardScreen';
import { EditorScreen } from '../editor/EditorScreen';
import { RememberDraft, type Draft } from '../editor/useSave';
import { HomeScreen } from '../editor/HomeScreen';
import { useI18n, LanguageContext } from '../i18n';
import {
  effectiveVoice,
  locales,
  defaultPreferences,
  type Language,
  type Preferences,
} from '../preferences';
import { SettingsScreen } from '../settings/SettingsScreen';
import { WelcomeSheet } from '../settings/WelcomeSheet';
import { useSpeechController } from '../speech/SpeechContext';
import { AccessibilityLocale } from '../ui/accessibilityLocale';
import { Notice } from '../ui/Notice';
import { useLibrarySnapshot, useLibraryStore } from '../library/LibraryContext';
import type { StoreActivity } from '../library/libraryStore';
import type { GridId, LibraryDocument } from '../library/types';
import { AppText } from '../ui/AppText';
import { Button, StartButton } from '../ui/Button';
import { useSystemBack } from '../ui/useSystemBack';
import { Screen } from '../ui/Screen';
import { LibraryProblemScreen } from './LibraryProblemScreen';
import { useKeyboardLayout, type LayoutFile } from './useKeyboardLayout';
import { StartScreen } from './StartScreen';
import { useWelcome, type WelcomeFile } from './useWelcome';

/** Where the user is. Grids are named by identity, never by name. */
type Route =
  | { screen: 'home' }
  | { screen: 'communicate'; gridId: GridId }
  | { screen: 'edit'; gridId: GridId };

const HOME: Route = { screen: 'home' };

export function LibraryScreens({
  layoutFile,
  welcomeFile,
  initial,
  learning,
}: {
  initial: Language;
  learning: AdaptiveStore;
  layoutFile: LayoutFile | null;
  welcomeFile: WelcomeFile | null;
}) {
  const snapshot = useLibrarySnapshot();
  const settings =
    snapshot.status === 'ready'
      ? snapshot.document.settings
      : { ...defaultPreferences(initial), keyboardAudioEnabled: false };
  const speech = useSpeechController();
  const { language } = settings;
  const voice = effectiveVoice(settings.voice);
  useEffect(() => {
    if (snapshot.status === 'ready') {
      speech.prepare({ language: locales[language], voice });
    }
  }, [speech, snapshot.status, language, voice]);
  return (
    <LanguageContext.Provider value={settings.language}>
      <AccessibilityLocale.Provider value={locales[settings.language]}>
        <Sections
          layoutFile={layoutFile}
          welcomeFile={welcomeFile}
          learning={learning}
          settings={settings}
        />
      </AccessibilityLocale.Provider>
    </LanguageContext.Provider>
  );
}

function Sections({
  layoutFile,
  welcomeFile,
  settings,
  learning,
}: {
  settings: Preferences;
  learning: AdaptiveStore;
  layoutFile: LayoutFile | null;
  welcomeFile: WelcomeFile | null;
}) {
  const { t } = useI18n();
  const store = useLibraryStore();
  const [section, setSection] = useState<
    'start' | 'keyboard' | 'grids' | 'settings'
  >('start');
  const keyboard = useKeyboardLayout(layoutFile);
  const welcome = useWelcome(welcomeFile);
  const [message, showMessage] = useState('');
  const current = useRef('');
  const keyboardOpen = useRef(false);
  const snapshot = useLibrarySnapshot();
  const { data } = useSyncExternalStore(learning.subscribe, learning.snapshot);
  // The keyboard and the live library must agree. A fallback locale is
  // enough for speech, but cannot establish a composition's language.
  function learningLanguage() {
    const state = store.getSnapshot();
    if (
      keyboardOpen.current &&
      snapshot.status === 'ready' &&
      state.status === 'ready' &&
      state.document.settings.language === settings.language
    )
      return settings.language;
  }
  // Account for batched edits synchronously without side effects inside
  // a React updater. Emptying the field starts a new composition.
  function setMessage(action: SetStateAction<string>) {
    const previous = current.current;
    const next = typeof action === 'string' ? action : action(previous);
    if (previous !== next) learning.edit(learningLanguage(), !previous, !next);
    current.current = next;
    showMessage(next);
  }
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // A failed write must never turn letter speech back on by itself.
  const [sessionMute, setSessionMute] = useState(false);
  const goToStart = () => {
    const state = store.getSnapshot();
    if (state.status === 'ready' && state.activity === 'backup') return;
    if (!locked.current) {
      // Start and system Back can precede a queued release in the same batch.
      keyboardOpen.current = false;
      setSaveError(false);
      setSection('start');
    }
  };
  const [draft, remember] = useState<Draft | null>(null);
  // Only a new ready screen consumes this handoff. Its sheet owns the
  // restored form from then on, including subsequent edits and cancellation.
  const ready = section === 'grids' && snapshot.status === 'ready';
  useEffect(() => {
    if (ready) {
      remember(null);
    }
  }, [ready]);
  // A held edit has priority over changes to preferences until the editor resumes.
  const available = snapshot.status === 'ready' && !draft;
  const busy =
    pending || (snapshot.status === 'ready' && snapshot.activity !== 'idle');
  useSystemBack(section !== 'start' && !ready, () => {
    if (
      snapshot.status === 'recoveryRequired' &&
      snapshot.activity === 'restoring'
    )
      return;
    if (!busy) goToStart();
  });
  async function change(values: Partial<Preferences>) {
    if (locked.current || !available || busy) return;
    if (values.keyboardAudioEnabled === false) setSessionMute(true);
    locked.current = true;
    setPending(true);
    setSaveError(false);
    try {
      const result = await store.updateSettings(values);
      if (
        result.status === 'saved' &&
        values.keyboardAudioEnabled !== undefined
      ) {
        setSessionMute(false);
      }
      setSaveError(
        result.status !== 'saved' &&
          !(
            result.status === 'notSaved' && result.reason === 'recoveryRequired'
          ),
      );
    } finally {
      locked.current = false;
      setPending(false);
    }
  }
  const problem = saveError ? 'saveFailed' : undefined;
  if (section === 'settings') {
    if (snapshot.status === 'loading')
      return <LoadingScreen onStart={goToStart} />;
    if (
      snapshot.status === 'recoveryRequired' &&
      snapshot.problem.cause === 'reconciliation' &&
      !draft
    ) {
      return (
        <LibraryProblemScreen
          snapshot={snapshot}
          draft={null}
          onStart={goToStart}
        />
      );
    }
    if (!available)
      return (
        <Screen>
          <View style={styles.back}>
            <StartButton label={t('start')} onPress={goToStart} />
          </View>
          <Notice tone="error" text={t('settingsUnavailable')} />
        </Screen>
      );
    return (
      <SettingsScreen
        keyboard={keyboard}
        learning={learning}
        settings={settings}
        onChange={change}
        busy={busy}
        error={problem && t(problem)}
        onStart={goToStart}
      />
    );
  }
  if (section === 'start') {
    return (
      <>
        <StartScreen
          onKeyboard={() => {
            keyboardOpen.current = true;
            setSection('keyboard');
          }}
          onGrids={() => setSection('grids')}
          onSettings={() => setSection('settings')}
        />
        {welcome.due && <WelcomeSheet first onClose={welcome.dismiss} />}
      </>
    );
  }
  if (section === 'keyboard') {
    return (
      <KeyboardScreen
        initialLayout={keyboard.layout}
        isOpen={() => keyboardOpen.current}
        grids={
          snapshot.status === 'ready' ? snapshot.document.grids : undefined
        }
        settings={
          sessionMute ? { ...settings, keyboardAudioEnabled: false } : settings
        }
        canSave={available && !busy}
        busy={busy}
        onAudioChange={enabled => change({ keyboardAudioEnabled: enabled })}
        error={
          !available && snapshot.status !== 'loading'
            ? 'settingsUnavailable'
            : problem
        }
        model={
          snapshot.status === 'ready' && data.enabled
            ? data.models[settings.language]
            : undefined
        }
        onRead={() => {
          const language = learningLanguage();
          if (language && current.current === message)
            learning.read(language, message);
        }}
        message={message}
        setMessage={setMessage}
        onStart={goToStart}
      />
    );
  }
  switch (snapshot.status) {
    case 'loading':
      return <LoadingScreen onStart={goToStart} />;
    case 'ready':
      return (
        <RememberDraft.Provider value={remember}>
          <ReadyScreens
            onStart={goToStart}
            initialDraft={snapshot.resumeDraft ? draft : null}
            document={snapshot.document}
            activity={snapshot.activity}
          />
        </RememberDraft.Provider>
      );
    default:
      return (
        <LibraryProblemScreen
          snapshot={snapshot}
          draft={draft}
          onStart={goToStart}
        />
      );
  }
}

function LoadingScreen({ onStart }: { onStart: () => void }) {
  const { t } = useI18n();
  return (
    <Screen testID="loading-screen">
      <View style={styles.back}>
        <StartButton label={t('start')} onPress={onStart} />
      </View>
      <View style={styles.center}>
        <AppText variant="body" tone="secondary">
          {t('libraryLoading')}
        </AppText>
      </View>
    </Screen>
  );
}

type ReadyScreensProps = {
  onStart: () => void;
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
function ReadyScreens({
  document,
  activity,
  initialDraft,
  onStart,
}: ReadyScreensProps) {
  const { t } = useI18n();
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

  useSystemBack(route.screen !== 'edit' || lost, () => {
    if (activity !== 'idle') return;
    if (route.screen === 'communicate') goHome();
    else onStart();
  });

  if (grid && route.screen === 'communicate') {
    return (
      <CommunicationScreen
        voice={effectiveVoice(document.settings.voice)}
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
      onStart={onStart}
      initialDraft={gridDraft}
      document={document}
      activity={activity}
      onOpenGrid={communicate}
      onEditGrid={edit}
    />
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start' },
  edit: { marginLeft: 'auto', maxWidth: '100%' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
