/**
 * The composition root with the in-memory Speaker and LibraryFiles: Start,
 * keyboard, library loading, navigation between Home, communication and the editor,
 * speech on screen changes, and the screens for stored data that cannot be
 * used. Native speech and storage are verified on the simulator and on a
 * device (docs/TESTING.md).
 *
 * @format
 */

import { defaultPreferences } from '../src/preferences';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { AccessibilityInfo, Alert, Platform, StyleSheet, useColorScheme, type AlertButton } from 'react-native';
import VoxTactaApp from '../App';
import { App } from '../src/app/App';
import { t } from '../src/i18n';
import { STARTER_GRID_NAME } from '../src/library/starter';
import {
  FakeLibraryFiles,
  textFile,
} from '../src/library/testing/FakeLibraryFiles';
import { card, grid, idNumber, sampleDocument } from '../src/library/testing/fixtures';
import type { LibraryDocument } from '../src/library/types';
import {
  parseDocumentText,
  serializeDocument,
} from '../src/library/validation';
import { createNativeSpeaker } from '../src/speech/nativeSpeaker';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';
import { themes, typography } from '../src/ui/tokens';

const mockedColorScheme = jest.mocked(useColorScheme);
const alert = jest.spyOn(Alert, 'alert');

beforeEach(() => {
  alert.mockReset();
  alert.mockImplementation(() => {});
});

afterEach(() => {
  mockedColorScheme.mockReset();
  mockedColorScheme.mockReturnValue('light');
});

function storedFiles(document: LibraryDocument = sampleDocument()) {
  const files = new FakeLibraryFiles();
  files.files.current = textFile(serializeDocument(document));
  files.files.recovery = textFile(serializeDocument(document));
  return files;
}

function stored(files: FakeLibraryFiles): LibraryDocument {
  const file = files.files.current;
  if (file.kind !== 'text') {
    throw new Error(`current document is ${file.kind}`);
  }
  const parsed = parseDocumentText(file.text);
  if (parsed.state !== 'VALID') {
    throw new Error(`current document is ${parsed.state}`);
  }
  return parsed.document;
}

function writes(files: FakeLibraryFiles) {
  return files.journal.filter(
    entry => entry.startsWith('write') || entry.startsWith('preserve'),
  );
}

async function openLibrary({
  files = storedFiles(),
  speaker = new FakeSpeaker(),
}: { files?: FakeLibraryFiles; speaker?: FakeSpeaker } = {}) {
  const view = await render(<App speaker={speaker} files={files} />);
  await enterGrids();
  return { files, speaker, view };
}

async function enterGrids() {
  await fireEvent.press(screen.getByRole('button', { name: 'Le mie griglie' }));
}

async function findHome() {
  return screen.findByRole('header', { name: t('homeTitle') });
}

function tileName(name: string, rows: number, columns: number, cards: number) {
  return `${name}, ${t('gridSize')(rows, columns)}, ${t('cardCount')(cards)}`;
}

// Jest has no layout engine: the tests report a landscape content area.
async function measure(testID: string) {
  await fireEvent.layout(screen.getByTestId(testID), {
    width: 1300,
    height: 800,
  });
}

async function openForCommunication(name: string) {
  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name }));
  await measure('communication-grid');
  return user;
}

function lastAlert() {
  const call = alert.mock.calls.at(-1);
  if (!call) {
    throw new Error('no confirmation was asked');
  }
  const [title, message, buttons] = call;
  return { title, message, buttons: (buttons ?? []) as AlertButton[] };
}

async function answerAlert(text: string) {
  const button = lastAlert().buttons.find(b => b.text === text);
  if (!button) {
    throw new Error(`no "${text}" button`);
  }
  await act(async () => {
    button.onPress?.();
  });
}

describe('start screen and keyboard', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const press = (name: string) => fireEvent.press(button(name));

  test('silently prepares only the saved voice before entering either screen', async () => {
    const speaker = Object.assign(new FakeSpeaker(), { prepare: jest.fn() });
    const files = storedFiles({
      ...sampleDocument(),
      settings: { ...defaultPreferences('de'), voice: 'id:local.de.1' },
    });
    await render(<App files={files} speaker={speaker} deviceLanguage="it" />);
    expect(speaker.prepare.mock.calls).toEqual([
      [{ language: 'de-DE', voice: 'id:local.de.1' }],
    ]);
    expect(speaker.requests).toEqual([]);
    expect(speaker.cancels).toEqual([]);
  });

  test('three destinations, with a way back from the existing grid list', async () => {
    const files = storedFiles();
    const speaker = new FakeSpeaker();
    const user = userEvent.setup();
    await render(<App files={files} speaker={speaker} />);
    expect(button('Tastiera')).toBeEnabled();
    expect(button('Le mie griglie')).toBeEnabled();
    expect(button('Impostazioni')).toBeEnabled();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.queryByText('Nuova griglia')).toBeNull();

    await user.press(button('Le mie griglie'));
    await findHome();
    expect(button(tileName('Casa', 2, 3, 3))).toBeEnabled();
    await user.press(button('Inizio'));
    expect(button('Tastiera')).toBeEnabled();
    expect(button('Impostazioni')).toBeEnabled();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(writes(files)).toEqual([]);
    expect(speaker.requests).toEqual([]);
  });

  test('Start describes the keyboard and the grids, and keeps Settings apart', async () => {
    await render(<App files={storedFiles()} speaker={new FakeSpeaker()} />);
    const keyboard =
      'Tasti grandi e ben distanziati, facili da toccare anche con movimenti poco precisi.';
    const grids =
      'Un familiare o un operatore prepara griglie di parole e immagini: basta toccare una carta per esprimere subito un bisogno, senza scrivere.';
    expect(screen.getByText(keyboard)).toBeVisible();
    expect(screen.getByText(grids)).toBeVisible();
    expect(button('Tastiera')).toHaveProp('accessibilityHint', keyboard);
    expect(button('Le mie griglie')).toHaveProp('accessibilityHint', grids);
    expect(button('Impostazioni')).not.toHaveProp('accessibilityHint');
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  test.each(['Le mie griglie', 'Impostazioni'])(
    '%s has an icon-only return to Start even when storage is unavailable',
    async destination => {
      const files = storedFiles();
      files.hold();
      files.nextReadFails = true;
      await render(<App files={files} speaker={new FakeSpeaker()} />);
      await press(destination);
      expect(screen.getByText(t('libraryLoading'))).toBeVisible();
      expect(button('Inizio')).toBeEnabled();
      expect(screen.queryByText('Inizio')).toBeNull();
      await act(async () => files.resume());
      const problem =
        destination === 'Impostazioni'
          ? t('settingsUnavailable')
          : t('recoveryTitle');
      expect(screen.getByText(problem)).toBeVisible();
      expect(screen.queryByText('Inizio')).toBeNull();
      await press('Inizio');
      expect(button('Tastiera')).toBeEnabled();
    },
  );

  test.each(['Le mie griglie', 'Impostazioni'])(
    '%s has an icon-only return to Start with a ready library',
    async destination => {
      await render(<App files={storedFiles()} speaker={new FakeSpeaker()} />);
      await press(destination);
      expect(screen.getByRole('header', { name: destination })).toBeVisible();
      expect(screen.queryByText('Inizio')).toBeNull();
      await press('Inizio');
      expect(button('Tastiera')).toBeEnabled();
    },
  );

  test('every letter works, with repeated letters, a space and single deletion', async () => {
    const files = storedFiles();
    const speaker = new FakeSpeaker();
    const user = userEvent.setup();
    await render(<App files={files} speaker={speaker} />);
    await user.press(button('Tastiera'));
    expect(button('Cancella')).toBeDisabled();
    expect(
      screen
        .getAllByRole('button', { name: /^[A-Z]$/ })
        .map(key => key.props.accessibilityLabel),
    ).toEqual(Array.from('ABCDEFGHILMNOPQRSTUVZ'));
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      if ('JKWXY'.includes(letter)) await press('Altre lettere');
      expect(button(letter)).toHaveProp('accessibilityLanguage', 'it-IT');
      await press(letter);
    }
    expect(screen.getByText('ABCDEFGHIJKLMNOPQRSTUVWXYZ')).toBeVisible();
    await user.press(button('Spazio'));
    await user.press(button('B'));
    await user.press(button('B'));
    await user.press(button('A'));
    await user.press(button('Cancella'));
    expect(screen.getByText('ABCDEFGHIJKLMNOPQRSTUVWXYZ BB')).toBeVisible();
    expect(writes(files)).toEqual([]);
    expect(speaker.requests).toHaveLength(29);
    expect(speaker.requests.slice(-3).map(r => r.text)).toEqual([
      'bi',
      'bi',
      'a',
    ]);
    expect(speaker.currentRequest).toBeNull();
  });

  test('no invisible leading or repeated spaces, and a correction removes only the last character', async () => {
    await render(<App files={storedFiles()} speaker={new FakeSpeaker()} />);
    await press('Tastiera');
    expect(button('Spazio')).toBeDisabled();
    const a = button('A').props.onClick;
    await act(async () => {
      a();
      a();
    });
    const space = button('Spazio').props.onClick;
    await act(async () => {
      space();
      space();
    });
    expect(button('Spazio')).toBeDisabled();
    await press('B');
    expect(screen.getByText('AA B')).toBeVisible();
    await press('Cancella');
    expect(button('Spazio')).toBeDisabled();
    await press('Cancella');
    expect(button('Spazio')).toBeEnabled();
    expect(screen.getByText('AA')).toBeVisible();
    await press('Cancella');
    await press('Cancella');
    expect(button('Cancella')).toBeDisabled();
    expect(screen.getByText('Tocca le lettere')).toBeVisible();
  });

  test('leaving accidentally keeps the message in memory only for this session', async () => {
    const files = storedFiles();
    const speaker = new FakeSpeaker();
    const view = await render(<App files={files} speaker={speaker} />);
    await press('Tastiera');
    // IO is also an Italian starter suggestion, even before typing.
    const expectEmptyMessage = () => {
      expect(button('Suggerimento IO')).toContainElement(screen.getByText('IO'));
      expect(screen.getByText(t('keyboardPrompt'))).toBeVisible();
      expect(button('Leggi')).toBeDisabled();
      expect(button('Cancella')).toBeDisabled();
    };
    expectEmptyMessage();
    await press('I');
    await press('O');
    await press('Inizio');
    expect(screen.queryByText('IO')).toBeNull();
    await enterGrids();
    await findHome();
    await press('Inizio');
    await press('Tastiera');
    expect(screen.getByText('IO')).toBeVisible();
    expect(button('Leggi')).toBeEnabled();
    expect(button('Cancella')).toBeEnabled();
    await view.unmount();
    files.restart();
    await render(<App files={files} speaker={speaker} />);
    await press('Tastiera');
    expectEmptyMessage();
    expect(writes(files)).toEqual([]);
  });

  test('loading and a failed read never interrupt typing or block returning to it', async () => {
    const files = storedFiles();
    files.hold();
    files.nextReadFails = true;
    await render(<App files={files} speaker={new FakeSpeaker()} />);
    await enterGrids();
    expect(screen.getByText(t('libraryLoading'))).toBeVisible();
    await press('Inizio');
    await press('Tastiera');
    await press('S');
    await act(async () => files.resume());
    await press('I');
    expect(screen.getByText('SI')).toBeVisible();
    await press('Inizio');
    await enterGrids();
    await screen.findByRole('header', { name: t('recoveryTitle') });
    await press('Inizio');
    await press('Tastiera');
    expect(screen.getByText('SI')).toBeVisible();
    expect(writes(files)).toEqual([]);
  });
});

describe('startup', () => {
  test('first launch: opening grids shows loading, then Home with the starter grid, stored before it is shown', async () => {
    const files = new FakeLibraryFiles();
    files.hold();
    await openLibrary({ files });

    expect(screen.getByText(t('libraryLoading'))).toBeOnTheScreen();
    expect(
      screen.queryByRole('header', { name: t('homeTitle') }),
    ).not.toBeOnTheScreen();

    await act(async () => {
      files.resume();
    });
    await findHome();

    expect(
      screen.getByRole('button', {
        name: tileName(STARTER_GRID_NAME, 2, 3, 6),
      }),
    ).toBeOnTheScreen();
    const starter = stored(files).grids;
    expect(starter).toHaveLength(1);
    expect(starter[0].cards.map(c => c.label).sort()).toEqual(
      ['Aiutami', 'Ho dolore', 'Ho sete', 'No', 'Sono stanco', 'Sì'].sort(),
    );
  });

  test('choosing a stored library opens Home with no write', async () => {
    const { files } = await openLibrary();
    await findHome();

    expect(
      screen.getByRole('button', { name: tileName('Casa', 2, 3, 3) }),
    ).toBeOnTheScreen();
    expect(writes(files)).toEqual([]);
  });

  // Jest has no VoxStorage module: the registered app must then stop at the
  // recovery screen, never show or create grids.
  test('the registered app reads through the native module, and reports its absence', async () => {
    await render(<VoxTactaApp />);
    await enterGrids();

    expect(
      await screen.findByRole('header', { name: t('recoveryTitle') }),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('recoveryBodyDamaged'))).toBeOnTheScreen();
    expect(screen.getByText(t('recoveryBodyPolicy'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('retry') })).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: t('restoreAction') }),
    ).not.toBeOnTheScreen();
  });
});

describe('communication', () => {
  test('an opened grid has no title and only Home and Edit outside its cards', async () => {
    await openLibrary();
    await findHome();

    await openForCommunication(tileName('Casa', 2, 3, 3));

    expect(screen.getByTestId('communication-screen')).toBeOnTheScreen();
    expect(screen.queryByRole('header')).not.toBeOnTheScreen();
    expect(screen.queryByText('Casa')).not.toBeOnTheScreen();
    const back = screen.getByRole('button', { name: t('backToHome') });
    expect(back).toHaveProp('accessibilityHint', t('backToHomeHint'));
    for (const label of ['Sì', 'Ho bisogno di una pausa', 'No']) {
      expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
    }
    const edit = screen.getByRole('button', { name: 'Modifica' });
    expect(edit).toHaveProp('accessibilityHint', t('editGridHint'));
    expect(screen.getByTestId('communication-grid')).not.toContainElement(edit);
    expect(screen.getAllByRole('button')).toHaveLength(5);
    expect(
      screen.getAllByTestId(/^communication-grid-empty-/, {
        includeHiddenElements: true,
      }),
    ).toHaveLength(3);
  });

  test('a card speaks its label in Italian through the composition root', async () => {
    const { speaker } = await openLibrary();
    await findHome();
    const user = await openForCommunication(tileName('Casa', 2, 3, 3));

    await user.press(
      screen.getByRole('button', { name: 'Ho bisogno di una pausa' }),
    );

    expect(speaker.requests).toHaveLength(1);
    expect(speaker.requests[0]).toMatchObject({
      text: 'Ho bisogno di una pausa',
      language: 'it-IT',
    });
  });

  test.each(['pending', 'speaking'] as const)(
    'going back to Home cancels %s speech, which never resumes',
    async phase => {
      const { speaker } = await openLibrary();
      await findHome();
      const user = await openForCommunication(tileName('Casa', 2, 3, 3));
      await user.press(screen.getByRole('button', { name: 'Sì' }));
      if (phase === 'speaking') {
        await act(async () => {
          speaker.start();
          speaker.deliver();
        });
      }
      const request = speaker.requests[0];

      await user.press(screen.getByRole('button', { name: t('backToHome') }));
      await act(async () => {
        speaker.deliver();
      });

      await findHome();
      expect(speaker.cancels).toEqual([request.id]);
      expect(speaker.currentRequest).toBeNull();
      expect(speaker.requests).toHaveLength(1);
    },
  );

  test('larger cells show larger labels: 2 x 3 above 4 x 6, 4 x 6 above 6 x 6', async () => {
    const document: LibraryDocument = {
      schemaVersion: 3,
      settings: defaultPreferences(),
      grids: [
        grid(1, 'Due per tre', 2, 3, [card(2, 0, 0, 'Sì')]),
        grid(3, 'Quattro per sei', 4, 6, [card(4, 0, 0, 'Sì')]),
        grid(5, 'Sei per sei', 6, 6, [card(6, 0, 0, 'Sì')]),
      ],
      images: [],
    };
    await openLibrary({ files: storedFiles(document) });
    await findHome();
    const sizeOfSi = async (name: string, rows: number, columns: number) => {
      const user = await openForCommunication(tileName(name, rows, columns, 1));
      const size = StyleSheet.flatten(screen.getByText('Sì').props.style)
        .fontSize;
      await user.press(screen.getByRole('button', { name: t('backToHome') }));
      await findHome();
      return size;
    };

    const large = await sizeOfSi('Due per tre', 2, 3);
    const medium = await sizeOfSi('Quattro per sei', 4, 6);
    const small = await sizeOfSi('Sei per sei', 6, 6);

    expect(large).toBeGreaterThanOrEqual(2 * typography.cardLabel.fontSize);
    expect(medium).toBeLessThan(large ?? 0);
    expect(small).toBeLessThan(medium ?? 0);
  });

  // Jest has no VoxSpeech module: the app's own native Speaker must then
  // report a failure, never pretend to speak.
  test('the native Speaker reports its absence, never pretends to speak', async () => {
    await render(<App speaker={createNativeSpeaker()} files={storedFiles()} />);
    await enterGrids();
    await findHome();
    const user = await openForCommunication(tileName('Casa', 2, 3, 3));

    await user.press(screen.getByRole('button', { name: 'No' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('speechErrorGeneric'),
    );
    expect(screen.getByRole('button', { name: 'No' })).toHaveStyle({
      backgroundColor: themes.light.colors.card.surface,
    });
  });
});

describe('editing', () => {
  const button = (name: string) => screen.getByRole('button', { name });

  test.each(['pending', 'speaking'] as const)(
    'Modifica cancels %s speech and Fine returns silently to the same grid',
    async phase => {
      const { speaker, files } = await openLibrary();
      await findHome();
      const user = await openForCommunication(tileName('Casa', 2, 3, 3));
      await user.press(button('No'));
      if (phase === 'speaking') {
        speaker.start();
        await act(() => speaker.deliver());
      }

      await user.press(button('Modifica'));
      await measure('editor-grid');
      expect(speaker.cancels).toEqual([speaker.requests[0].id]);
      expect(speaker.currentRequest).toBeNull();
      expect(screen.queryByTestId('communication-screen')).toBeNull();
      expect(
        screen.getByRole('header', { name: 'Modalità modifica' }),
      ).toBeVisible();
      expect(button(t('emptyCellName')(1, 2))).toBeEnabled();
      await user.press(button('No'));
      expect(
        screen.getByRole('header', { name: 'Modifica carta' }),
      ).toBeVisible();
      await user.press(button('Annulla'));
      await user.press(button('Fine'));
      await measure('communication-grid');
      await act(() => speaker.deliver());

      expect(screen.queryByTestId('editor-screen')).toBeNull();
      expect(screen.queryByText('Modalità modifica')).toBeNull();
      expect(screen.queryByRole('button', { name: /^Cella vuota/ })).toBeNull();
      expect(button('Modifica')).toBeEnabled();
      expect(speaker.requests).toHaveLength(1);
      expect(writes(files)).toEqual([]);
      await user.press(button('Sì'));
      expect(speaker.requests.map(r => r.text)).toEqual(['No', 'Sì']);
    },
  );

  test('Modifica and Fine keep the opened grid identity even with duplicate names', async () => {
    const files = storedFiles({
      ...sampleDocument(),
      grids: [grid(1, 'Casa', 2, 3), grid(2, 'Casa', 1, 1)],
    });
    const { speaker } = await openLibrary({ files });
    await findHome();
    const user = await openForCommunication(tileName('Casa', 1, 1, 0));
    await user.press(button('Modifica'));
    await measure('editor-grid');
    expect(
      screen.getByText('Tocca una cella per aggiungere una carta.'),
    ).toBeVisible();
    await user.press(button(t('emptyCellName')(1, 1)));
    await user.type(screen.getByLabelText(t('cardLabelField')), 'Acqua');
    await user.press(button('Aggiungi'));
    await screen.findByRole('button', { name: 'Acqua' });
    expect(screen.getByText('Tocca una carta per modificarla.')).toBeVisible();
    await user.press(button('Fine'));
    await measure('communication-grid');
    expect(button('Acqua')).toBeEnabled();
    expect(
      screen.queryByTestId(/^communication-grid-empty-/, {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    expect(stored(files).grids.map(g => g.cards.length)).toEqual([0, 1]);
    expect(writes(files)).toEqual(['write current']);
    expect(speaker.requests).toEqual([]);
  });

  test('Modifica remains available after speech failure and Fine starts a fresh visit', async () => {
    const { speaker } = await openLibrary();
    await findHome();
    const user = await openForCommunication(tileName('Casa', 2, 3, 3));
    await user.press(button('No'));
    speaker.fail('voiceUnavailable');
    await act(() => speaker.deliver());
    expect(screen.getByRole('alert')).toHaveTextContent(t('speechErrorNoVoice'));
    await user.press(button('Modifica'));
    expect(screen.queryByRole('alert')).toBeNull();
    await user.press(button('Fine'));
    expect(screen.getByTestId('communication-screen')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(speaker.requests).toHaveLength(1);
  });

  test('the editor never speaks', async () => {
    const user = userEvent.setup();
    const { speaker } = await openLibrary();
    await findHome();

    await user.press(screen.getByRole('button', { name: 'Modifica Casa' }));
    await measure('editor-grid');
    expect(
      screen.getByRole('header', { name: 'Modalità modifica' }),
    ).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Sì' }));

    expect(
      screen.getByRole('header', { name: t('editCardTitle') }),
    ).toBeOnTheScreen();
    expect(speaker.requests).toEqual([]);
  });

  test('a card changed in the editor is the card that communication shows and speaks', async () => {
    const user = userEvent.setup();
    const { speaker } = await openLibrary();
    await findHome();

    await user.press(screen.getByRole('button', { name: 'Modifica Casa' }));
    await measure('editor-grid');
    await user.press(screen.getByRole('button', { name: 'Sì' }));
    const field = screen.getByLabelText(t('cardLabelField'));
    await user.clear(field);
    await user.type(field, 'Sì, grazie');
    await user.press(screen.getByRole('button', { name: t('saveAction') }));
    await screen.findByRole('button', { name: 'Sì, grazie' });
    await user.press(screen.getByRole('button', { name: t('backToHome') }));
    await findHome();
    await openForCommunication(tileName('Casa', 2, 3, 3));
    await user.press(screen.getByRole('button', { name: 'Sì, grazie' }));

    expect(speaker.requests.map(r => r.text)).toEqual(['Sì, grazie']);
  });

  test('a new grid opens in the editor, then is listed last on Home', async () => {
    const user = userEvent.setup();
    await openLibrary();
    await findHome();

    await user.press(screen.getByRole('button', { name: t('newGrid') }));
    await user.type(screen.getByLabelText(t('gridNameField')), 'Scuola');
    await user.press(screen.getByRole('button', { name: t('createAction') }));

    expect(
      await screen.findByRole('header', { name: 'Scuola' }),
    ).toBeOnTheScreen();
    await measure('editor-grid');
    expect(
      screen.getAllByRole('button', { name: /^Cella vuota/ }),
    ).toHaveLength(6);
    await user.press(screen.getByRole('button', { name: t('backToHome') }));
    await findHome();
    const tiles = screen.getAllByRole('button', { name: /, \d+ righ?[ae], / });
    expect(tiles.at(-1)).toHaveAccessibleName(tileName('Scuola', 2, 3, 0));
  });
});

test('follows the system appearance, including changes while running', async () => {
  mockedColorScheme.mockReturnValue('dark');
  const files = storedFiles();
  const speaker = new FakeSpeaker();
  const { view } = await openLibrary({ files, speaker });
  await findHome();

  expect(screen.getByTestId('home-screen')).toHaveStyle({
    backgroundColor: themes.dark.colors.app.background,
  });
  await openForCommunication(tileName('Casa', 2, 3, 3));
  expect(screen.getByTestId('communication-screen')).toHaveStyle({
    backgroundColor: themes.dark.colors.app.background,
  });
  expect(screen.getByRole('button', { name: 'Sì' })).toHaveStyle({
    backgroundColor: themes.dark.colors.card.surface,
  });

  mockedColorScheme.mockReturnValue('light');
  await view.rerender(<App speaker={speaker} files={files} />);

  expect(screen.getByTestId('communication-screen')).toHaveStyle({
    backgroundColor: themes.light.colors.app.background,
  });
  expect(screen.getByRole('button', { name: 'Sì' })).toHaveStyle({
    backgroundColor: themes.light.colors.card.surface,
  });
});

describe('stored data that cannot be used', () => {
  function damagedFiles() {
    const files = storedFiles();
    files.files.current = textFile('{"schemaVersion":1,"grids":[');
    return files;
  }

  describe.each(['android', 'ios'] as const)('%s confirmation dismissal', os => {
    const original = Platform.OS;
    beforeEach(() => {
      Object.assign(Platform, { OS: os });
    });
    afterEach(() => {
      Object.assign(Platform, { OS: original });
    });

    test.each(['grid', 'card', 'restore'])('%s keeps cancellation passive', async flow => {
      const files = flow === 'restore' ? damagedFiles() : storedFiles();
      await openLibrary({ files });
      const press = async (name: string) =>
        fireEvent.press(await screen.findByRole('button', { name }));
      if (flow === 'card') {
        await press('Modifica Casa');
        await measure('editor-grid');
        await press('Sì');
        await press(t('deleteCardAction'));
      } else {
        await press(flow === 'restore' ? t('restoreAction') : 'Elimina Casa');
      }
      expect(alert).toHaveBeenCalledTimes(1);
      const options = alert.mock.calls[0][3];
      expect(options).toEqual(os === 'android' ? { cancelable: true } : undefined);
      await act(async () => options?.onDismiss?.());
      await answerAlert(t('cancel'));
      expect(writes(files)).toEqual([]);
    });
  });

  test('a damaged document with a valid recovery copy: restored only after confirmation, the damaged file kept', async () => {
    const user = userEvent.setup();
    const files = damagedFiles();
    await openLibrary({ files });

    expect(
      await screen.findByRole('header', { name: t('recoveryTitle') }),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('recoveryBodyDamaged'))).toBeOnTheScreen();
    expect(screen.getByText(t('recoveryBodyCanRestore'))).toBeOnTheScreen();

    await user.press(
      screen.getByRole('button', { name: t('restoreAction') }),
    );
    const { title, message, buttons } = lastAlert();
    expect(title).toBe(t('restoreConfirmTitle'));
    expect(message).toBe(t('restoreConfirmBody'));
    expect(buttons).toEqual([
      expect.objectContaining({ text: t('cancel'), style: 'cancel' }),
      expect.objectContaining({ text: t('restoreConfirmAction') }),
    ]);
    expect(writes(files)).toEqual([]);

    await answerAlert(t('restoreConfirmAction'));

    await findHome();
    expect(
      screen.getByRole('button', { name: tileName('Casa', 2, 3, 3) }),
    ).toBeOnTheScreen();
    expect(stored(files)).toEqual(sampleDocument());
    expect([...files.evidence.values()]).toEqual([
      textFile('{"schemaVersion":1,"grids":['),
    ]);
  });

  test('cancelling the restore writes nothing', async () => {
    const user = userEvent.setup();
    const files = damagedFiles();
    await openLibrary({ files });
    await screen.findByRole('header', { name: t('recoveryTitle') });

    await user.press(
      screen.getByRole('button', { name: t('restoreAction') }),
    );
    await answerAlert(t('cancel'));

    expect(writes(files)).toEqual([]);
    expect(
      screen.getByRole('header', { name: t('recoveryTitle') }),
    ).toBeOnTheScreen();
  });

  test('unconfirmed restore remains announced and read-only until verification', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    try {
      const files = damagedFiles();
      files.planWrite('current', { result: 'late', applied: true });
      await openLibrary({ files });
      await fireEvent.press(
        await screen.findByRole('button', { name: t('restoreAction') }),
      );
      await answerAlert(t('restoreConfirmAction'));
      files.nextReadFails = true;
      await act(async () => files.finishLate());
      for (const failAgain of [true, false]) {
        expect(screen.queryByText(t('restoreFailed'))).toBeNull();
        expect(
          await screen.findByText(t('restoreUnconfirmed')),
        ).toBeOnTheScreen();
        expect(announce).toHaveBeenCalledWith(t('restoreUnconfirmed'));
        expect(announce).not.toHaveBeenCalledWith(t('restoreFailed'));
        expect(
          screen.queryByRole('button', { name: t('restoreAction') }),
        ).toBeNull();
        files.nextReadFails = failAgain;
        await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
      }
      await findHome();
      expect(files.files.current).toEqual(files.files.recovery);
      expect(writes(files)).toEqual(['preserve current', 'write current']);
    } finally {
      announce.mockRestore();
    }
  });

  test('a restore that fails says so and deletes nothing', async () => {
    const user = userEvent.setup();
    const files = damagedFiles();
    files.planWrite('current', { result: 'failed' });
    await openLibrary({ files });
    await screen.findByRole('header', { name: t('recoveryTitle') });

    await user.press(
      screen.getByRole('button', { name: t('restoreAction') }),
    );
    await answerAlert(t('restoreConfirmAction'));

    expect(await screen.findByText(t('restoreFailed'))).toBeOnTheScreen();
    // The damaged file was moved aside as evidence: the current one is gone.
    expect(screen.getByText(t('recoveryBodyMissingCurrent'))).toBeOnTheScreen();
    expect(files.evidence.size).toBe(1);
    expect(files.files.recovery).toEqual(
      textFile(serializeDocument(sampleDocument())),
    );
  });

  test('"Riprova" reads the documents again', async () => {
    const user = userEvent.setup();
    const files = storedFiles();
    files.nextReadFails = true;
    await openLibrary({ files });
    await screen.findByRole('header', { name: t('recoveryTitle') });
    expect(
      screen.queryByRole('button', { name: t('restoreAction') }),
    ).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: t('retry') }));

    await findHome();
    expect(writes(files)).toEqual([]);
  });

  test('no document but other VoxTacta data: nothing is created', async () => {
    const files = new FakeLibraryFiles();
    files.images = ['00000000-0000-4000-8000-0000000000aa.jpg'];
    await openLibrary({ files });

    expect(
      await screen.findByRole('header', { name: t('recoveryTitle') }),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('recoveryBodyMissingWithData'))).toBeOnTheScreen();
    expect(writes(files)).toEqual([]);
  });

  test('no document and a store that cannot be listed: nothing is created', async () => {
    const files = new FakeLibraryFiles();
    files.listingFails = true;
    await openLibrary({ files });

    expect(
      await screen.findByText(t('recoveryBodyMissingUnknown')),
    ).toBeOnTheScreen();
    expect(writes(files)).toEqual([]);
  });

  test('a document of a newer version is left untouched', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = textFile('{"schemaVersion":4,"grids":[]}');
    await openLibrary({ files });

    expect(
      await screen.findByRole('header', { name: t('unsupportedTitle') }),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('unsupportedBody'))).toBeOnTheScreen();
    expect(writes(files)).toEqual([]);
  });

  test('a starter grid that cannot be saved: a message and "Riprova"', async () => {
    const user = userEvent.setup();
    const files = new FakeLibraryFiles();
    files.planWrite('current', { result: 'failed' });
    await openLibrary({ files });

    expect(
      await screen.findByRole('header', { name: t('starterFailedTitle') }),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('starterFailedBody'))).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: t('retry') }));

    await findHome();
    expect(stored(files).grids[0].name).toBe(STARTER_GRID_NAME);
  });

  test('checking an uncertain save that finds a problem says the change may not be saved', async () => {
    const user = userEvent.setup();
    const files = storedFiles();
    await openLibrary({ files });
    await findHome();
    files.planWrite('current', { result: 'unknown', applied: true });

    await user.press(screen.getByRole('button', { name: 'Rinomina Casa' }));
    const field = screen.getByLabelText(t('gridNameField'));
    await user.clear(field);
    await user.type(field, 'Cucina');
    files.nextReadFails = true;
    await user.press(screen.getByRole('button', { name: t('saveAction') }));

    expect(
      await screen.findByRole('header', { name: t('recoveryTitle') }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(t('recoveryBodyUnconfirmedChange')),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('recoveryBodyPolicy'))).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: t('retry') }));
    await findHome();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: tileName('Cucina', 2, 3, 3) }),
      ).toBeOnTheScreen(),
    );
  });
});

describe('interrupted edits and rapid activation', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const press = (name: string) => fireEvent.press(button(name));

  async function beginCard(edit = false) {
    const { files } = await openLibrary();
    await findHome();
    await press(t('editGridName')('Casa'));
    await measure('editor-grid');
    await press(edit ? 'Sì' : t('emptyCellName')(1, 2));
    return files;
  }

  test.each([true, false])(
    'W-UI-1: after failed reads, retry checks the card without replay (applied %s)',
    async applied => {
      const files = await beginCard();
      const text = '  Ho fame adesso\n🍎 ';
      await fireEvent.changeText(
        screen.getByLabelText(t('cardLabelField')),
        text,
      );
      files.planWrite('current', { result: 'unknown', applied });
      files.nextReadFails = true;
      await press(t('addAction'));
      await screen.findByText(t('recoveryBodyUnconfirmedChange'));
      if (applied) {
        files.nextReadFails = true;
        await press(t('retry'));
        await screen.findByText(t('recoveryBodyUnconfirmedChange'));
      }
      expect(screen.queryByRole('button', { name: t('addAction') })).toBeNull();
      await press(t('retry'));
      expect(writes(files)).toEqual(['write current']);
      if (!applied) {
        expect(
          await screen.findByLabelText(t('cardLabelField')),
        ).toHaveDisplayValue(text);
        expect(screen.getByText(t('cellPosition')(1, 2))).toBeOnTheScreen();
        expect(screen.getByText(t('saveNotApplied'))).toBeOnTheScreen();
        await press(t('addAction'));
      }
      await waitFor(() =>
        expect(screen.queryByLabelText(t('cardLabelField'))).toBeNull(),
      );
      expect(writes(files)).toHaveLength(applied ? 1 : 2);
      expect(stored(files).grids[0].cards).toHaveLength(4);
      expect(stored(files).grids[0].cards[3]).toMatchObject({
        label: text.trim(),
        row: 0,
        column: 1,
      });
    },
  );

  test.each([false, true])(
    'both delivered dimensions reach the same-batch submission, interrupted %s',
    async interrupted => {
      const { files } = await openLibrary();
      await findHome();
      await press(t('newGrid'));
      await fireEvent.changeText(
        screen.getByLabelText(t('gridNameField')),
        'Prova',
      );
      const moreRows = activation(t('moreRows'));
      const moreColumns = activation(t('moreColumns'));
      const create = activation(t('createAction'));
      if (interrupted) {
        files.planWrite('current', { result: 'unknown', applied: false });
        files.nextReadFails = true;
      }
      await act(async () => {
        moreRows();
        moreColumns();
        create();
        create();
      });
      expect(writes(files)).toEqual(['write current']);
      if (interrupted) {
        await press(t('retry'));
        expect(screen.getByLabelText(t('rowsValue')(3))).toBeOnTheScreen();
        expect(screen.getByLabelText(t('columnsValue')(4))).toBeOnTheScreen();
        await press(t('createAction'));
      }
      expect(stored(files).grids).toHaveLength(3);
      expect(stored(files).grids[2]).toMatchObject({
        name: 'Prova',
        rows: 3,
        columns: 4,
      });
    },
  );

  test('retry restores the chosen dimensions and original untrimmed grid name', async () => {
    const { files } = await openLibrary();
    await findHome();
    await press(t('newGrid'));
    await press(t('moreRows'));
    await press(t('fewerColumns'));
    await fireEvent.changeText(
      screen.getByLabelText(t('gridNameField')),
      '  Prova ',
    );
    files.planWrite('current', { result: 'unknown', applied: false });
    files.nextReadFails = true;
    await press(t('createAction'));
    await screen.findByText(t('recoveryTitle'));
    await press(t('retry'));
    expect(await screen.findByLabelText(t('gridNameField'))).toHaveDisplayValue(
      '  Prova ',
    );
    expect(writes(files)).toHaveLength(1);
    await press(t('createAction'));
    expect(stored(files).grids[2]).toMatchObject({
      name: 'Prova',
      rows: 3,
      columns: 2,
    });
  });

  test('a retry settled while typing retains the interrupted draft for the next library visit', async () => {
    const { files } = await openLibrary();
    await findHome();
    await press('Rinomina Casa');
    await fireEvent.changeText(
      screen.getByLabelText(t('gridNameField')),
      'Prova',
    );
    files.planWrite('current', { result: 'unknown', applied: false });
    files.nextReadFails = true;
    await press(t('saveAction'));
    await screen.findByText(t('recoveryTitle'));
    files.hold();
    await press(t('retry'));
    await press('Inizio');
    await press('Tastiera');
    await press('B');
    await act(async () => files.resume());
    await press('A');
    expect(screen.getByText('BA')).toBeVisible();
    await press('Inizio');
    await enterGrids();
    expect(await screen.findByLabelText(t('gridNameField'))).toHaveDisplayValue(
      'Prova',
    );
    expect(writes(files)).toEqual(['write current']);
    expect(stored(files)).toEqual(sampleDocument());
  });

  test.each(['deleted', 'changed'])(
    'a %s edit target requires explicit resolution and preserves the text',
    async kind => {
      const files = await beginCard(true);
      await fireEvent.changeText(
        screen.getByLabelText(t('cardLabelField')),
        'Bozza sospesa',
      );
      files.planWrite('current', { result: 'unknown', applied: false });
      files.nextReadFails = true;
      await press(t('saveAction'));
      await screen.findByText(t('recoveryTitle'));
      const newer = storedFiles({
        ...sampleDocument(),
        grids:
          kind === 'deleted'
            ? []
            : [grid(1, 'Casa', 2, 3, [card(2, 0, 0, 'Nuovo')])],
      }).files.current;
      files.files.current = newer;
      await press(t('retry'));
      expect(await screen.findByText('Bozza sospesa')).toBeOnTheScreen();
      expect(
        screen.queryByRole('button', { name: t('saveAction') }),
      ).toBeNull();
      expect(
        screen.queryByRole('button', { name: t('restoreAction') }),
      ).toBeNull();
      await press('Scarta la bozza e riapri le griglie');
      await findHome();
      expect(writes(files)).toEqual(['write current']);
      expect(files.files.current).toEqual(newer);
    },
  );

  // Deliver both activations to the same rendered Pressable before React
  // can commit disabled. RNTL fireEvent is async, so use the captured props.
  function activation(name: string) {
    const target = button(name);
    const handler = target.props.onClick;
    expect(handler).toEqual(expect.any(Function));
    return handler as () => void;
  }

  test.each(['grid', 'card'])(
    'W-UI-3: last delivered paste, duplicate %s submit, failed attempt and explicit retry',
    async kind => {
      const creating = kind === 'grid';
      const files = creating ? (await openLibrary()).files : await beginCard();
      if (creating) {
        await findHome();
        await press(t('newGrid'));
      }
      const field = screen.getByLabelText(
        t(creating ? 'gridNameField' : 'cardLabelField'),
      );
      const action = t(creating ? 'createAction' : 'addAction');
      await fireEvent.changeText(field, 'Cucin');
      const submit = activation(action);
      files.planWrite('current', { result: 'failed' });
      await act(async () => {
        await fireEvent.changeText(field, 'Cucina 🍝');
        submit();
        submit();
      });
      expect(writes(files)).toEqual(['write current']);
      await screen.findByText(t('saveFailed'));
      const retry = activation(action);
      await act(async () => {
        retry();
        retry();
      });
      expect(writes(files)).toEqual(['write current', 'write current']);
      const grids = stored(files).grids;
      expect(
        creating ? grids.map(g => g.name) : grids[0].cards.map(c => c.label),
      ).toContain('Cucina 🍝');
      expect(creating ? grids.length : grids[0].cards.length).toBe(
        creating ? 3 : 4,
      );
    },
  );
});

test.each([true, false])(
  'W-UI-2: no previous failure or announcement on a new visit (same grid %s)',
  async same => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {})
      .mockClear();
    try {
      const { speaker } = await openLibrary();
      await findHome();
      const first = tileName('Casa', 2, 3, 3);
      const user = await openForCommunication(first);
      await user.press(screen.getByRole('button', { name: 'Sì' }));
      const requestId = speaker.requests[0].id;
      await act(async () => {
        speaker.fail('voiceUnavailable');
        speaker.deliver();
      });
      expect(screen.getByText(t('speechErrorNoVoice'))).toBeOnTheScreen();
      expect(announce).toHaveBeenCalledTimes(1);
      await user.press(screen.getByRole('button', { name: t('backToHome') }));
      await openForCommunication(same ? first : tileName('Vuota', 1, 1, 0));
      if (same) {
        await user.press(screen.getByRole('button', { name: 'Sì' }));
      }
      await act(async () => {
        speaker.queueEvent({
          type: 'failed',
          requestId,
          error: 'audioSessionFailed',
        });
        speaker.deliver();
      });
      expect(screen.queryByRole('alert')).toBeNull();
      expect(announce).toHaveBeenCalledTimes(1);
    } finally {
      announce.mockRestore();
    }
  },
);

test('W-UI-3b: rename stores the last delivered character in the submit batch', async () => {
  const { files } = await openLibrary();
  await findHome();
  await fireEvent.press(screen.getByRole('button', { name: 'Rinomina Casa' }));
  const input = screen.getByLabelText(t('gridNameField'));
  await fireEvent.changeText(input, 'Cucin');
  const submit = screen.getByRole('button', { name: t('saveAction') }).props
    .onClick;
  await act(async () => {
    await fireEvent.changeText(input, 'Cucina');
    submit();
  });
  expect(stored(files).grids[0].name).toBe('Cucina');
});

test('a replaced sheet ignores a late deletion confirmation from a different card', async () => {
  const { files } = await openLibrary();
  await findHome();
  const press = (name: string) =>
    fireEvent.press(screen.getByRole('button', { name }));
  await press('Modifica Casa');
  await measure('editor-grid');
  await press('Sì');
  await press(t('deleteCardAction'));
  const stale = lastAlert().buttons.find(b => b.style === 'destructive')!;
  await press(t('cancel'));
  await press('No');
  await act(async () => {
    stale.onPress?.();
  });
  expect(screen.getByLabelText(t('cardLabelField'))).toHaveDisplayValue('No');
  expect(writes(files)).toEqual([]);
});

test('a submitted sheet cannot create again after settlement in the same render batch', async () => {
  const { files } = await openLibrary();
  await findHome();
  await fireEvent.press(screen.getByRole('button', { name: t('newGrid') }));
  await fireEvent.changeText(screen.getByLabelText(t('gridNameField')), 'Una');
  const click = screen.getByRole('button', { name: t('createAction') }).props
    .onClick;
  await act(async () => {
    click();
    await new Promise<void>(resolve => setImmediate(resolve));
    click();
  });
  expect(stored(files).grids.map(g => g.name)).toEqual([
    'Casa',
    'Vuota',
    'Una',
  ]);
});

test('a pending Home deletion cannot strand a new draft when it enters recovery', async () => {
  const { files } = await openLibrary();
  await findHome();
  files.hold();
  files.planWrite('current', { result: 'unknown', applied: false });
  files.nextReadFails = true;
  await fireEvent.press(screen.getByRole('button', { name: 'Elimina Casa' }));
  const confirm = lastAlert().buttons.find(b => b.style === 'destructive')!;
  const create = screen.getByRole('button', { name: t('newGrid') });
  await act(async () => {
    confirm.onPress?.();
    create.props.onClick();
  });
  expect(screen.queryByLabelText(t('gridNameField'))).toBeNull();
  expect(screen.getByRole('button', { name: t('newGrid') })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Modifica Casa' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Inizio' })).toBeDisabled();
  await act(async () => {
    files.resume();
  });
  await screen.findByText(t('recoveryBodyUnconfirmedChange'));
  await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
  await findHome();
  expect(writes(files)).toEqual(['write current']);
  expect(stored(files)).toEqual(sampleDocument());
});

describe('card images (M4A)', () => {
  const press = (name: string) =>
    fireEvent.press(screen.getByRole('button', { name }));
  const hidden = { includeHiddenElements: true };
  const first = {
    id: '00000000-0000-4000-8000-000000009000',
    mediaType: 'image/png',
    width: 40,
    height: 20,
  } as const;
  const second = {
    ...first,
    id: '00000000-0000-4000-8000-000000009001',
    mediaType: 'image/jpeg',
  } as const;
  async function begin() {
    const app = await openLibrary();
    await findHome();
    await press('Modifica Casa');
    await measure('editor-grid');
    await press('Ho bisogno di una pausa');
    app.files.nextImage = { kind: 'imported', asset: first };
    await press('Aggiungi immagine');
    expect(screen.getByLabelText('Anteprima della carta')).toHaveProp(
      'source',
      { uri: `file:///images/${first.id}.png` },
    );
    return app;
  }

  test('editing offers one Photos picker and keeps image changes in the draft', async () => {
    const { files, speaker } = await openLibrary();
    await findHome();
    await press('Modifica Casa');
    await measure('editor-grid');
    await press('Ho bisogno di una pausa');

    const button = (name: string) => screen.getByRole('button', { name });
    const expectNoSourceChoice = () => {
      expect(
        screen.queryAllByRole('button', { name: /^(File|Foto)$/ }),
      ).toHaveLength(0);
    };
    expectNoSourceChoice();
    expect(
      screen.getByRole('header', { name: 'Altre azioni' }),
    ).toBeOnTheScreen();
    expect(screen.queryAllByRole('image')).toHaveLength(0);
    expect(button('Aggiungi immagine')).toHaveProp(
      'accessibilityHint',
      'Apre Foto.',
    );
    expect(
      screen.queryByRole('button', { name: 'Rimuovi immagine' }),
    ).toBeNull();
    files.nextImage = { kind: 'imported', asset: first };
    await press('Aggiungi immagine');
    expectNoSourceChoice();
    expect(
      screen.queryByRole('button', { name: 'Aggiungi immagine' }),
    ).toBeNull();
    expect(button('Sostituisci immagine')).toBeEnabled();
    expect(button('Sposta')).toBeDisabled();
    files.nextImage = { kind: 'cancelled' };
    await press('Sostituisci immagine');
    expect(screen.getByLabelText(t('imagePreview'))).toHaveProp('source', {
      uri: `file:///images/${first.id}.png`,
    });
    await press('Rimuovi immagine');
    expect(button('Aggiungi immagine')).toBeEnabled();
    expect(screen.queryByLabelText(t('imagePreview'))).toBeNull();
    expect(files.journal.filter(x => x.startsWith('import'))).toEqual([
      'import photos',
      'import photos',
    ]);
    await press('Annulla');
    expect(writes(files)).toEqual([]);
    expect(speaker.requests).toEqual([]);
  });

  test('select, save, reopen, preview and speak the full label despite a local image error', async () => {
    const { files, view } = await begin();
    expect(writes(files)).toEqual([]);
    await press('Salva');
    expect(stored(files).images).toEqual([first]);
    expect(stored(files).grids[0].cards[1]).toMatchObject({
      row: 0,
      column: 2,
      imageId: first.id,
    });
    await view.unmount();
    files.restart();
    const { speaker } = await openLibrary({ files });
    await findHome();
    expect(screen.getByTestId('grid-preview-image', hidden)).toHaveProp(
      'source',
      { uri: `file:///images/${first.id}.png` },
    );
    await openForCommunication(tileName('Casa', 2, 3, 3));
    const image = screen.getByTestId('communication-card-image', hidden);
    expect(image).toHaveProp('resizeMode', 'contain');
    await fireEvent(image, 'error', { nativeEvent: { error: 'unreadable' } });
    expect(screen.getByTestId('image-unavailable', hidden)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sì' })).toHaveStyle({
      justifyContent: 'center',
    });
    await press('Ho bisogno di una pausa');
    expect(speaker.requests.map(r => r.text)).toEqual([
      'Ho bisogno di una pausa',
    ]);
    expect(writes(files)).toEqual(['write current']);
  });

  test('picker cancellation, import failure and edit cancellation preserve the saved image and label', async () => {
    const { files } = await begin();
    await press('Salva');
    await press('Ho bisogno di una pausa');
    await fireEvent.changeText(
      screen.getByLabelText(t('cardLabelField')),
      'Bozza',
    );
    files.nextImage = { kind: 'cancelled' };
    await press('Sostituisci immagine');
    expect(screen.queryByRole('alert')).toBeNull();
    files.nextImage = { kind: 'failed' };
    await press('Sostituisci immagine');
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByLabelText(t('cardLabelField'))).toHaveDisplayValue(
      'Bozza',
    );
    expect(screen.getByLabelText('Anteprima della carta')).toHaveProp(
      'source',
      { uri: `file:///images/${first.id}.png` },
    );
    files.nextImage = { kind: 'imported', asset: second };
    await press('Sostituisci immagine');
    expect(screen.getByLabelText('Anteprima della carta')).toHaveProp(
      'source',
      { uri: `file:///images/${idNumber(0x9003)}.jpg` },
    );
    await press('Annulla');
    expect(stored(files).images).toEqual([first]);
    expect(stored(files).grids[0].cards[1].label).toBe(
      'Ho bisogno di una pausa',
    );
    expect(writes(files)).toEqual(['write current']);
  });

  test('failed replacement and uncertain removal retain drafts without replay or collection', async () => {
    const { files } = await begin();
    await press('Salva');
    await press('Ho bisogno di una pausa');
    files.nextImage = { kind: 'imported', asset: second };
    await press('Sostituisci immagine');
    files.planWrite('current', { result: 'failed' });
    await press('Salva');
    expect(stored(files).images).toEqual([first]);
    expect(screen.getByText(t('saveFailed'))).toBeOnTheScreen();
    await press('Salva');
    expect(stored(files).images).toEqual([second]);
    await press('Ho bisogno di una pausa');
    await press('Rimuovi immagine');
    files.planWrite('current', { result: 'unknown', applied: false });
    files.nextReadFails = true;
    await press('Salva');
    await screen.findByText(t('recoveryBodyUnconfirmedChange'));
    expect(files.images).toEqual([`${first.id}.png`, `${second.id}.jpg`]);
    await press(t('retry'));
    await screen.findByText(t('saveNotApplied'));
    expect(screen.queryByLabelText('Anteprima della carta')).toBeNull();
    expect(stored(files).images).toEqual([second]);
    await press('Salva');
    expect(stored(files).images).toEqual([]);
    expect(stored(files).grids[0].cards[1].imageId).toBeNull();
    expect(files.files.recovery).toMatchObject({
      text: expect.stringContaining(second.id),
    });
    expect(files.images).toHaveLength(2);
  });

  test('add with image waits for import and resumes the same asset after an unapplied write', async () => {
    const { files } = await openLibrary();
    await findHome();
    await press('Modifica Casa');
    await measure('editor-grid');
    await press(t('emptyCellName')(1, 2));
    await fireEvent.changeText(
      screen.getByLabelText(t('cardLabelField')),
      'Ora',
    );
    files.hold();
    files.nextImage = { kind: 'imported', asset: first };
    // Do not await the held import inside fireEvent.
    expect(
      screen.queryAllByRole('button', {
        name: /^(Foto|File|Sposta|Elimina la carta)$/,
      }),
    ).toHaveLength(0);
    const choose = screen.getByRole('button', { name: 'Aggiungi immagine' })
      .props.onClick;
    await act(async () => {
      choose();
      choose();
    });
    expect(screen.getByRole('button', { name: t('addAction') })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Aggiungi immagine' }),
    ).toBeDisabled();
    expect(writes(files)).toEqual([]);
    await act(async () => files.resume());
    expect(
      screen.getByRole('button', { name: 'Sostituisci immagine' }),
    ).toBeEnabled();
    files.planWrite('current', { result: 'unknown', applied: false });
    files.nextReadFails = true;
    await press(t('addAction'));
    await screen.findByText(t('recoveryBodyUnconfirmedChange'));
    await press(t('retry'));
    await screen.findByLabelText('Anteprima della carta');
    expect(stored(files).images).toEqual([]);
    await press(t('addAction'));
    expect(stored(files).grids[0].cards[3]).toMatchObject({
      imageId: first.id,
      label: 'Ora',
      row: 0,
      column: 1,
    });
    expect(files.journal.filter(x => x.startsWith('import'))).toEqual([
      'import photos',
    ]);
  });
});

describe('moving cards in the editor (M3A)', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const press = (name: string) => fireEvent.press(button(name));
  const source = 'Sì, selezionata, riga 1, colonna 1. Annulla spostamento';
  const empty = 'Sposta qui, riga 2, colonna 3';
  const occupied = 'Inserisci al posto di No, riga 2, colonna 2';
  async function begin() {
    const app = await openLibrary();
    await findHome();
    await press('Modifica Casa');
    await measure('editor-grid');
    await press('Sì');
    await press('Sposta');
    await measure('editor-grid');
    return app;
  }

  test.each([source, 'Annulla', 'Le mie griglie'])(
    'cancelling via %s is silent and leaves no selection',
    async cancel => {
      const { files, speaker } = await begin();
      expect(button(source)).toBeSelected();
      expect(
        screen.getByRole('header', { name: 'Sposta carta' }),
      ).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Fine' })).toBeNull();
      expect(button(occupied)).toBeEnabled();
      expect(button(empty)).toBeEnabled();
      expect(screen.getByText(/scorrono/)).toBeOnTheScreen();
      await press(cancel);
      if (cancel === 'Le mie griglie') {
        await press('Modifica Casa');
      }
      await measure('editor-grid');
      await press(t('emptyCellName')(2, 3));
      expect(screen.getByText(t('newCardTitle'))).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: 'Sposta' })).toBeNull();
      expect(writes(files)).toEqual([]);
      expect(speaker.requests).toEqual([]);
    },
  );

  test('move, reopen and speak only a deliberate communication tap', async () => {
    const { files, speaker, view } = await begin();
    await press(empty);
    await measure('editor-grid');
    expect(button(t('emptyCellName')(1, 1))).toBeEnabled();
    expect(stored(files).grids[0].cards[0]).toEqual(card(2, 1, 2, 'Sì'));
    expect(speaker.requests).toEqual([]);
    await view.unmount();
    files.restart();
    const reopened = await openLibrary({ files });
    await findHome();
    await openForCommunication(tileName('Casa', 2, 3, 3));
    expect(button('Modifica')).toBeEnabled();
    expect(screen.getAllByRole('button')).toHaveLength(5);
    expect(button('Sì')).toHaveStyle({ top: 406, left: 2 * (1276 / 3 + 12) });
    await press('Sì');
    expect(reopened.speaker.requests.map(r => r.text)).toEqual(['Sì']);
    expect(writes(files)).toEqual(['write current']);
  });

  test('a full 6 x 6 grid offers every insertion in row order without image operations', async () => {
    const asset = {
      id: idNumber(100),
      mediaType: 'image/png' as const,
      width: 40,
      height: 20,
    };
    const cards = Array.from({ length: 36 }, (_, i) => ({
      ...card(i + 2, Math.floor(i / 6), i % 6, i ? 'No' : 'Sì'),
      imageId: i % 2 ? null : asset.id,
    }));
    const files = storedFiles({
      schemaVersion: 3,
      settings: defaultPreferences(),
      grids: [grid(1, 'Casa', 6, 6, cards)],
      images: [asset],
    });
    files.images = [`${asset.id}.png`];
    const { speaker } = await openLibrary({ files });
    await findHome();
    await press('Modifica Casa');
    await measure('editor-grid');
    files.journal.length = 0;
    await press('Sì');
    await press('Sposta');
    await measure('editor-grid');
    expect(
      screen
        .getAllByRole('button', { name: /^Inserisci al posto di No/ })
        .map(b => b.props.accessibilityLabel),
    ).toEqual(
      cards
        .slice(1)
        .map(c => t('moveInsert')(c.label, c.row + 1, c.column + 1)),
    );
    await press('Inserisci al posto di No, riga 6, colonna 6');
    expect(files.journal).toEqual(['write current']);
    expect(files.images).toEqual([`${asset.id}.png`]);
    expect(stored(files).images).toEqual([asset]);
    expect(stored(files).grids[0].cards).toEqual([
      { ...cards[0], row: 5, column: 5 },
      ...cards.slice(1).map((c, i) => ({
        ...c,
        row: Math.floor(i / 6),
        column: i % 6,
      })),
    ]);
    expect(speaker.requests).toEqual([]);
  });

  test('same-turn activations submit once, failure needs explicit retry', async () => {
    const { files, speaker } = await begin();
    files.planWrite('current', { result: 'failed' });
    const submit = button(occupied).props.onClick;
    const other = button(empty).props.onClick;
    await act(async () => {
      submit();
      submit();
      other();
    });
    expect(writes(files)).toEqual(['write current']);
    expect(stored(files)).toEqual(sampleDocument());
    await screen.findByText(t('saveFailed'));
    await press('Riprova');
    expect(stored(files).grids[0].cards[2]).toEqual(card(4, 1, 0, 'No'));
    expect(writes(files)).toEqual(['write current', 'write current']);
    expect(speaker.requests).toEqual([]);
  });

  test('a delayed destination from before failure cannot replace the retry', async () => {
    const { files } = await begin();
    const stale = button(empty).props.onClick;
    files.planWrite('current', { result: 'failed' });
    await press(occupied);
    await screen.findByText(t('saveFailed'));
    expect(button(empty)).toBeDisabled();
    await act(async () => {
      stale();
    });
    expect(writes(files)).toEqual(['write current']);
    expect(stored(files)).toEqual(sampleDocument());
    await press('Annulla');
    await act(async () => {
      stale();
    });
    expect(writes(files)).toEqual(['write current']);
  });

  test('delivered text or a pending image change cannot be discarded by Move', async () => {
    const { files } = await openLibrary();
    await findHome();
    await press('Modifica Casa');
    await measure('editor-grid');
    await press('Sì');
    const move = button('Sposta').props.onClick;
    const field = screen.getByLabelText(t('cardLabelField'));
    await fireEvent.changeText(field, 'Forse');
    expect(button('Sposta')).toBeDisabled();
    await act(async () => {
      move();
    });
    expect(field).toHaveDisplayValue('Forse');
    await fireEvent.changeText(field, 'Sì');
    expect(button('Sposta')).toBeEnabled();
    files.nextImage = {
      kind: 'imported',
      asset: {
        id: idNumber(0x9000),
        mediaType: 'image/png',
        width: 40,
        height: 20,
      },
    };
    await press('Aggiungi immagine');
    expect(button('Sposta')).toBeDisabled();
    await act(async () => {
      move();
    });
    expect(screen.getByLabelText(t('imagePreview'))).toBeOnTheScreen();
    expect(writes(files)).toEqual([]);
  });

  test('checking disables destinations and navigation until confirmation', async () => {
    const { files } = await begin();
    files.planWrite('current', { result: 'late', applied: true });
    await press(occupied);
    await screen.findByText(t('checkingSave'));
    for (const name of [empty, occupied, source, 'Annulla', 'Le mie griglie']) {
      expect(button(name)).toBeDisabled();
    }
    expect(stored(files)).toEqual(sampleDocument());
    await act(async () => {
      files.finishLate();
    });
    await screen.findByText(t('editorInstructions'));
    expect(stored(files).grids[0].cards[0]).toEqual(card(2, 1, 1, 'Sì'));
    expect(writes(files)).toEqual(['write current']);
  });

  test.each([true, false])(
    'recovery Retry only reads after unknown insertion, applied %s',
    async applied => {
      const { files, speaker } = await begin();
      files.planWrite('current', { result: 'unknown', applied });
      files.nextReadFails = true;
      await press(occupied);
      await screen.findByText(t('recoveryBodyUnconfirmedChange'));
      expect(screen.getByText(/Sì.*No/)).toBeOnTheScreen();
      await press('Riprova');
      expect(writes(files)).toEqual(['write current']);
      if (applied) {
        await findHome();
      } else {
        await screen.findByText(t('saveNotApplied'));
        expect(stored(files)).toEqual(sampleDocument());
        await press('Riprova');
      }
      expect(writes(files)).toHaveLength(applied ? 1 : 2);
      expect(stored(files).grids[0].cards[0]).toEqual(card(2, 1, 1, 'Sì'));
      expect(stored(files).grids[0].cards[2]).toEqual(card(4, 1, 0, 'No'));
      expect(speaker.requests).toEqual([]);
    },
  );
});
