/**
 * Home, "Le mie griglie", with the real library store over the in-memory
 * LibraryFiles: the grid list, creation, renaming, confirmed deletion, the
 * empty library and the outcome of every save. Native storage is verified
 * by XCTest and on the simulator (docs/TESTING.md).
 *
 * @format
 */

import { defaultPreferences } from '../../preferences';
import {
  act,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';
import { t } from '../../i18n';
import { LibraryProvider, useLibrarySnapshot } from '../../library/LibraryContext';
import { LibraryStore } from '../../library/libraryStore';
import { MAX_GRID_NAME_LENGTH } from '../../library/limits';
import { FakeLibraryFiles, textFile } from '../../library/testing/FakeLibraryFiles';
import { grid, idNumber, sampleDocument } from '../../library/testing/fixtures';
import type { LibraryDocument } from '../../library/types';
import { parseDocumentText, serializeDocument } from '../../library/validation';
import { HomeScreen } from '../HomeScreen';

const alert = jest.spyOn(Alert, 'alert');

beforeEach(() => {
  alert.mockReset();
  alert.mockImplementation(() => {});
});

function storedFiles(document: LibraryDocument) {
  const files = new FakeLibraryFiles();
  files.files.current = textFile(serializeDocument(document));
  files.files.recovery = textFile(serializeDocument(document));
  return files;
}

/** The durable current document on the fake device. */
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
  return files.journal.filter(entry => entry.startsWith('write'));
}

async function renderHome(files = storedFiles(sampleDocument())) {
  const store = new LibraryStore(files);
  const onOpenGrid = jest.fn();
  const onEditGrid = jest.fn();
  function Harness() {
    const snapshot = useLibrarySnapshot();
    return snapshot.status === 'ready' ? (
      <HomeScreen
        onStart={jest.fn()}
        document={snapshot.document}
        activity={snapshot.activity}
        onOpenGrid={onOpenGrid}
        onEditGrid={onEditGrid}
      />
    ) : null;
  }
  store.start();
  const view = await render(
    <LibraryProvider store={store}>
      <Harness />
    </LibraryProvider>,
  );
  await screen.findByRole('header', { name: t('homeTitle') });
  return { files, store, onOpenGrid, onEditGrid, view };
}

/** The tiles that open a grid, in list order. */
function tiles() {
  return screen.queryAllByRole('button', { name: /, \d+ righ?[ae], / });
}

function tileName(name: string, rows: number, columns: number, cards: number) {
  return `${name}, ${t('gridSize')(rows, columns)}, ${t('cardCount')(cards)}`;
}

/** The last confirmation asked with Alert.alert. */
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

async function openNewGridSheet() {
  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: t('newGrid') }));
  return user;
}

describe('the grid list', () => {
  test('lists every grid in creation order with its name, size and number of cards', async () => {
    await renderHome();

    expect(tiles().map(tile => tile.props.accessibilityLabel)).toEqual([
      tileName('Casa', 2, 3, 3),
      tileName('Vuota', 1, 1, 0),
    ]);
    expect(screen.getByText('Casa')).toBeOnTheScreen();
    expect(screen.getByText('2 righe, 3 colonne · 3 carte')).toBeOnTheScreen();
    expect(screen.getByText('1 riga, 1 colonna · Nessuna carta')).toBeOnTheScreen();
  });

  test('every grid shows a decorative preview of its cells', async () => {
    await renderHome();

    const preview = screen.getByTestId(`grid-preview-${idNumber(1)}`, {
      includeHiddenElements: true,
    });
    expect(
      within(preview).getAllByTestId(/-cell-/, { includeHiddenElements: true }),
    ).toHaveLength(6);
    expect(
      within(preview).getByText('Ho bisogno di una pausa', {
        includeHiddenElements: true,
      }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Ho bisogno di una pausa')).not.toBeOnTheScreen();
  });

  test('pressing a grid opens it for communication', async () => {
    const user = userEvent.setup();
    const { onOpenGrid, onEditGrid } = await renderHome();

    const tile = screen.getByRole('button', { name: tileName('Vuota', 1, 1, 0) });
    expect(tile).toHaveProp('accessibilityHint', t('openGridHint'));
    await user.press(tile);

    expect(onOpenGrid).toHaveBeenCalledTimes(1);
    expect(onOpenGrid).toHaveBeenCalledWith(idNumber(5));
    expect(onEditGrid).not.toHaveBeenCalled();
  });

  test('"Modifica" opens the grid in the editor', async () => {
    const user = userEvent.setup();
    const { onOpenGrid, onEditGrid } = await renderHome();

    await user.press(screen.getByRole('button', { name: 'Modifica Casa' }));

    expect(onEditGrid).toHaveBeenCalledWith(idNumber(1));
    expect(onOpenGrid).not.toHaveBeenCalled();
  });

  test('two grids with the same name are two grids', async () => {
    const user = userEvent.setup();
    const document: LibraryDocument = {
      schemaVersion: 3,
      settings: defaultPreferences(),
      grids: [grid(1, 'Casa', 2, 2), grid(2, 'Casa', 3, 3)],
      images: [],
    };
    const { files, onEditGrid } = await renderHome(storedFiles(document));

    expect(tiles()).toHaveLength(2);
    const edits = screen.getAllByRole('button', { name: 'Modifica Casa' });
    await user.press(edits[1]);
    expect(onEditGrid).toHaveBeenCalledWith(idNumber(2));

    await user.press(screen.getAllByRole('button', { name: 'Elimina Casa' })[1]);
    await answerAlert(t('deleteAction'));

    await waitFor(() => expect(tiles()).toHaveLength(1));
    expect(stored(files).grids.map(g => g.id)).toEqual([idNumber(1)]);
  });

  test('a long name is shown in full, never cut', async () => {
    const name = 'Una griglia con un nome davvero molto lungo '.repeat(2).trim();
    await renderHome(
      storedFiles({
        schemaVersion: 3,
        settings: defaultPreferences(),
        grids: [grid(1, name, 2, 2)],
        images: [],
      }),
    );

    const text = screen.getByText(name);
    expect(text).not.toHaveProp('numberOfLines', expect.anything());
  });
});

describe('a new grid', () => {
  test('starts empty at 2 x 3, is added at the end of the list and opens in the editor', async () => {
    const { files, onEditGrid } = await renderHome();
    const user = await openNewGridSheet();

    expect(screen.getByRole('header', { name: t('newGridTitle') })).toBeOnTheScreen();
    expect(screen.getByLabelText(t('rowsValue')(2))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('columnsValue')(3))).toBeOnTheScreen();
    await user.type(screen.getByLabelText(t('gridNameField')), 'Scuola');
    await user.press(screen.getByRole('button', { name: t('createAction') }));

    await waitFor(() => expect(onEditGrid).toHaveBeenCalledTimes(1));
    const grids = stored(files).grids;
    expect(grids).toHaveLength(3);
    expect(grids[2]).toMatchObject({ name: 'Scuola', rows: 2, columns: 3, cards: [] });
    expect(onEditGrid).toHaveBeenCalledWith(grids[2].id);
    expect(
      screen.queryByRole('header', { name: t('newGridTitle') }),
    ).not.toBeOnTheScreen();
    expect(tiles().at(-1)).toHaveAccessibleName(tileName('Scuola', 2, 3, 0));
  });

  test('rows and columns go independently from 1 to 6', async () => {
    const { files } = await renderHome();
    const user = await openNewGridSheet();

    const fewerRows = screen.getByRole('button', { name: t('fewerRows') });
    await user.press(fewerRows);
    expect(screen.getByLabelText(t('rowsValue')(1))).toBeOnTheScreen();
    expect(fewerRows).toBeDisabled();
    const moreColumns = screen.getByRole('button', { name: t('moreColumns') });
    for (let i = 0; i < 5; i++) {
      await user.press(moreColumns);
    }
    expect(screen.getByLabelText(t('columnsValue')(6))).toBeOnTheScreen();
    expect(moreColumns).toBeDisabled();
    expect(screen.getByRole('button', { name: t('moreRows') })).toBeEnabled();
    expect(screen.getByRole('button', { name: t('fewerColumns') })).toBeEnabled();

    await user.type(screen.getByLabelText(t('gridNameField')), 'Lettere');
    await user.press(screen.getByRole('button', { name: t('createAction') }));

    await waitFor(() => expect(stored(files).grids).toHaveLength(3));
    expect(stored(files).grids[2]).toMatchObject({ rows: 1, columns: 6 });
  });

  test('a blank name is refused with a message; nothing is written', async () => {
    const { files } = await renderHome();
    const user = await openNewGridSheet();

    await user.type(screen.getByLabelText(t('gridNameField')), '   ');
    await user.press(screen.getByRole('button', { name: t('createAction') }));

    expect(screen.getByText(t('gridNameBlank'))).toBeOnTheScreen();
    expect(writes(files)).toEqual([]);
    expect(screen.getByRole('header', { name: t('newGridTitle') })).toBeOnTheScreen();
  });

  test('a name over the limit is refused, never cut', async () => {
    const { files } = await renderHome();
    const user = await openNewGridSheet();
    const long = 'a'.repeat(MAX_GRID_NAME_LENGTH + 1);

    await user.type(screen.getByLabelText(t('gridNameField')), long);
    await user.press(screen.getByRole('button', { name: t('createAction') }));

    expect(
      screen.getByText(t('gridNameTooLong')(MAX_GRID_NAME_LENGTH)),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText(t('gridNameField'))).toHaveDisplayValue(long);
    expect(writes(files)).toEqual([]);
  });

  test('cancelling writes nothing', async () => {
    const { files } = await renderHome();
    const user = await openNewGridSheet();

    await user.type(screen.getByLabelText(t('gridNameField')), 'Scuola');
    await user.press(screen.getByRole('button', { name: t('cancel') }));

    expect(
      screen.queryByRole('header', { name: t('newGridTitle') }),
    ).not.toBeOnTheScreen();
    expect(writes(files)).toEqual([]);
    expect(tiles()).toHaveLength(2);
  });
});

describe('renaming', () => {
  test('starts from the current name and keeps the grid in its place', async () => {
    const user = userEvent.setup();
    const { files } = await renderHome();

    await user.press(screen.getByRole('button', { name: 'Rinomina Casa' }));
    const field = screen.getByLabelText(t('gridNameField'));
    expect(field).toHaveDisplayValue('Casa');
    await user.clear(field);
    await user.type(field, 'Cucina');
    await user.press(screen.getByRole('button', { name: t('saveAction') }));

    await waitFor(() =>
      expect(tiles()[0]).toHaveAccessibleName(tileName('Cucina', 2, 3, 3)),
    );
    const grids = stored(files).grids;
    expect(grids[0]).toMatchObject({ id: idNumber(1), name: 'Cucina' });
    expect(grids[0].cards).toEqual(sampleDocument().grids[0].cards);
  });

  test('a blank name is refused; the grid keeps its name', async () => {
    const user = userEvent.setup();
    const { files } = await renderHome();

    await user.press(screen.getByRole('button', { name: 'Rinomina Casa' }));
    await user.clear(screen.getByLabelText(t('gridNameField')));
    await user.press(screen.getByRole('button', { name: t('saveAction') }));

    expect(screen.getByText(t('gridNameBlank'))).toBeOnTheScreen();
    expect(writes(files)).toEqual([]);
  });
});

describe('deleting', () => {
  test('asks for confirmation first; cancelling keeps the grid', async () => {
    const user = userEvent.setup();
    const { files } = await renderHome();

    await user.press(screen.getByRole('button', { name: 'Elimina Casa' }));

    const { title, message, buttons } = lastAlert();
    expect(title).toBe(t('deleteGridTitle')('Casa'));
    expect(message).toBe(t('deleteGridBody'));
    expect(buttons).toEqual([
      expect.objectContaining({ text: t('cancel'), style: 'cancel' }),
      expect.objectContaining({ text: t('deleteAction'), style: 'destructive' }),
    ]);
    expect(writes(files)).toEqual([]);

    await answerAlert(t('cancel'));

    expect(writes(files)).toEqual([]);
    expect(tiles()).toHaveLength(2);
  });

  test('confirming deletes the grid and its cards', async () => {
    const user = userEvent.setup();
    const { files } = await renderHome();

    await user.press(screen.getByRole('button', { name: 'Elimina Casa' }));
    await answerAlert(t('deleteAction'));

    await waitFor(() => expect(tiles()).toHaveLength(1));
    expect(stored(files).grids.map(g => g.name)).toEqual(['Vuota']);
  });

  test('deleting the last grid leaves an empty library; no starter grid comes back', async () => {
    const user = userEvent.setup();
    const document: LibraryDocument = {
      schemaVersion: 3,
      settings: defaultPreferences(),
      grids: [grid(1, 'Unica', 2, 3)],
      images: [],
    };
    const { files, view } = await renderHome(storedFiles(document));

    await user.press(screen.getByRole('button', { name: 'Elimina Unica' }));
    await answerAlert(t('deleteAction'));

    expect(await screen.findByText(t('homeEmptyTitle'))).toBeOnTheScreen();
    expect(screen.getByText(t('homeEmptyBody'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('newGrid') })).toBeOnTheScreen();
    expect(stored(files).grids).toEqual([]);

    // Another launch over the same files.
    await view.unmount();
    files.journal.length = 0;
    await renderHome(files);
    expect(screen.getByText(t('homeEmptyTitle'))).toBeOnTheScreen();
    expect(tiles()).toHaveLength(0);
    expect(writes(files)).toEqual([]);
  });
});

describe('saving', () => {
  // The recovery file already holds the durable document, so a commit
  // writes the current document only.
  test('a failed save keeps the sheet open with the draft and says so', async () => {
    const { files, onEditGrid } = await renderHome();
    files.planWrite('current', { result: 'failed' });
    const user = await openNewGridSheet();

    await user.type(screen.getByLabelText(t('gridNameField')), 'Scuola');
    await user.press(screen.getByRole('button', { name: t('createAction') }));

    expect(await screen.findByText(t('saveFailed'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('gridNameField'))).toHaveDisplayValue('Scuola');
    expect(onEditGrid).not.toHaveBeenCalled();
    expect(stored(files).grids).toHaveLength(2);
    expect(tiles()).toHaveLength(2);

    // The same draft can be saved again.
    await user.press(screen.getByRole('button', { name: t('createAction') }));
    await waitFor(() => expect(onEditGrid).toHaveBeenCalledTimes(1));
    expect(stored(files).grids).toHaveLength(3);
  });

  test('while saving, the sheet shows it and its actions wait', async () => {
    const { files, onEditGrid } = await renderHome();
    const user = await openNewGridSheet();
    await user.type(screen.getByLabelText(t('gridNameField')), 'Scuola');
    files.hold();

    await user.press(screen.getByRole('button', { name: t('createAction') }));

    expect(await screen.findByText(t('saving'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('createAction') })).toBeDisabled();
    expect(screen.getByRole('button', { name: t('cancel') })).toBeDisabled();
    expect(onEditGrid).not.toHaveBeenCalled();

    await act(async () => {
      files.resume();
    });
    await waitFor(() => expect(onEditGrid).toHaveBeenCalledTimes(1));
  });

  test('a save whose outcome is unknown is checked before anything is reported', async () => {
    const { files, onEditGrid } = await renderHome();
    files.planWrite('current', { result: 'unknown', applied: false });
    const user = await openNewGridSheet();
    await user.type(screen.getByLabelText(t('gridNameField')), 'Scuola');
    files.hold();

    await user.press(screen.getByRole('button', { name: t('createAction') }));
    // The uncertain write; then the store reads the documents again.
    await waitFor(() => expect(files.waitingCalls).toBe(1));
    await act(async () => {
      files.release();
    });
    await waitFor(() => expect(files.journal.at(-1)).toBe('write current'));
    expect(await screen.findByText(t('checkingSave'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('createAction') })).toBeDisabled();
    expect(screen.queryByText(t('saveFailed'))).not.toBeOnTheScreen();

    await act(async () => {
      files.resume();
    });

    expect(await screen.findByText(t('saveNotApplied'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('gridNameField'))).toHaveDisplayValue('Scuola');
    expect(onEditGrid).not.toHaveBeenCalled();
    expect(tiles()).toHaveLength(2);
  });

  test('a save whose unknown outcome turns out applied is saved', async () => {
    const { files, onEditGrid } = await renderHome();
    files.planWrite('current', { result: 'unknown', applied: true });
    const user = await openNewGridSheet();

    await user.type(screen.getByLabelText(t('gridNameField')), 'Scuola');
    await user.press(screen.getByRole('button', { name: t('createAction') }));

    await waitFor(() => expect(onEditGrid).toHaveBeenCalledTimes(1));
    expect(stored(files).grids).toHaveLength(3);
    expect(screen.queryByText(t('saveNotApplied'))).not.toBeOnTheScreen();
  });

  test('a deletion that fails says so and keeps the grid', async () => {
    const user = userEvent.setup();
    const { files } = await renderHome();
    files.planWrite('current', { result: 'failed' });

    await user.press(screen.getByRole('button', { name: 'Elimina Casa' }));
    await answerAlert(t('deleteAction'));

    expect(await screen.findByText(t('saveFailed'))).toBeOnTheScreen();
    expect(tiles()).toHaveLength(2);
    expect(stored(files).grids).toHaveLength(2);
  });
});

test('a six-row preview leaves room above the label for each image', async () => {
  const id = idNumber(7);
  const files = storedFiles({
    schemaVersion: 3,
    settings: defaultPreferences(),
    grids: [
      grid(1, 'Casa', 6, 6, [
        { id: idNumber(2), row: 5, column: 5, label: 'Sì', imageId: id },
      ]),
    ],
    images: [{ id, mediaType: 'image/png', width: 20, height: 20 }],
  });
  await renderHome(files);
  const hidden = { includeHiddenElements: true };
  const preview = screen.getByTestId(`grid-preview-${idNumber(1)}`, hidden);
  const last = within(preview).getByTestId(/-cell-5-5$/, hidden);
  expect(within(last).getByTestId('grid-preview-image', hidden)).toHaveProp(
    'resizeMode',
    'contain',
  );
  // 4 pt gaps, 6 pt chrome, 13 pt thumbnail line, at least 16 pt of picture.
  expect(
    (preview.parent!.props.style.height - 5 * 4) / 6 - 6 - 13,
  ).toBeGreaterThanOrEqual(16);
});
