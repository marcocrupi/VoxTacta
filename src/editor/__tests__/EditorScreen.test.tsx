/**
 * The grid editor with the real library store over the in-memory
 * LibraryFiles: cards added, changed and deleted at fixed cells, with stable
 * identities, confirmed deletion and the outcome of every save. The editor
 * has no speech provider: it never speaks (the app test checks it too).
 *
 * @format
 */

import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { AccessibilityInfo, Alert, LayoutAnimation, type AlertButton } from 'react-native';
import { t } from '../../i18n';
import { LibraryProvider, useLibrarySnapshot } from '../../library/LibraryContext';
import { LibraryStore } from '../../library/libraryStore';
import { MAX_CARD_LABEL_LENGTH } from '../../library/limits';
import { FakeLibraryFiles, textFile } from '../../library/testing/FakeLibraryFiles';
import { idNumber, sampleDocument } from '../../library/testing/fixtures';
import type { Grid, LibraryDocument } from '../../library/types';
import { parseDocumentText, serializeDocument } from '../../library/validation';
import { EditorScreen } from '../EditorScreen';

const alert = jest.spyOn(Alert, 'alert');

beforeEach(() => {
  alert.mockReset();
  alert.mockImplementation(() => {});
});

const CASA = idNumber(1);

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

function storedGrid(files: FakeLibraryFiles): Grid {
  const found = stored(files).grids.find(g => g.id === CASA);
  if (!found) {
    throw new Error('grid not stored');
  }
  return found;
}

function writes(files: FakeLibraryFiles) {
  return files.journal.filter(entry => entry.startsWith('write'));
}

async function renderEditor() {
  const files = new FakeLibraryFiles();
  const text = serializeDocument(sampleDocument());
  files.files.current = textFile(text);
  files.files.recovery = textFile(text);
  const store = new LibraryStore(files);
  const onHome = jest.fn();
  const onDone = jest.fn();
  function Harness() {
    const snapshot = useLibrarySnapshot();
    if (snapshot.status !== 'ready') {
      return null;
    }
    const grid = snapshot.document.grids.find(g => g.id === CASA);
    return grid ? (
      <EditorScreen
        grid={grid}
        activity={snapshot.activity}
        onHome={onHome}
        onDone={onDone}
      />
    ) : null;
  }
  store.start();
  await render(
    <LibraryProvider store={store}>
      <Harness />
    </LibraryProvider>,
  );
  await screen.findByRole('header', { name: 'Casa' });
  await fireEvent.layout(screen.getByTestId('editor-grid'), {
    width: 1200,
    height: 700,
  });
  return { files, store, onHome, onDone };
}

function emptyCell(row: number, column: number) {
  return screen.getByRole('button', {
    name: t('emptyCellName')(row + 1, column + 1),
  });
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

test('shows the grid name and size, its cards by label and its empty cells as places to add a card', async () => {
  await renderEditor();

  expect(screen.getByText(t('gridSize')(2, 3))).toBeOnTheScreen();
  expect(screen.getByText(t('editorInstructions'))).toBeOnTheScreen();
  // Neither navigation action belongs to the grid.
  const [back, done, ...cells] = screen.getAllByRole('button');
  expect(back).toHaveAccessibleName(t('backToHome'));
  expect(done).toHaveAccessibleName('Fine');
  expect(done).toHaveProp('accessibilityHint', t('openGridHint'));
  const names = cells.map(button => button.props.accessibilityLabel);
  expect(names).toEqual([
    'Sì',
    t('emptyCellName')(1, 2),
    'Ho bisogno di una pausa',
    t('emptyCellName')(2, 1),
    'No',
    t('emptyCellName')(2, 3),
  ]);
  expect(screen.getByRole('button', { name: 'Sì' })).toHaveProp('accessibilityHint', 
    t('editCardHint'),
  );
  expect(emptyCell(0, 1)).toHaveProp('accessibilityHint', t('emptyCellHint'));
});

test('a card added to an empty cell is saved at that cell with a new identity', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();

  await user.press(emptyCell(1, 2));
  expect(screen.getByRole('header', { name: t('newCardTitle') })).toBeOnTheScreen();
  expect(screen.getByText(t('cellPosition')(2, 3))).toBeOnTheScreen();
  await user.type(screen.getByLabelText(t('cardLabelField')), 'Acqua');
  await user.press(screen.getByRole('button', { name: t('addAction') }));

  expect(await screen.findByRole('button', { name: 'Acqua' })).toBeOnTheScreen();
  expect(
    screen.queryByRole('header', { name: t('newCardTitle') }),
  ).not.toBeOnTheScreen();
  const added = storedGrid(files).cards.find(c => c.label === 'Acqua');
  expect(added).toMatchObject({ row: 1, column: 2, imageId: null });
  const before = sampleDocument().grids[0].cards.map(c => c.id);
  expect(before).not.toContain(added?.id);
  expect(storedGrid(files).cards.filter(c => before.includes(c.id))).toEqual(
    sampleDocument().grids[0].cards,
  );
});

test('a letter, a word and a phrase are all cards with a label (D4)', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();

  for (const [row, column, label] of [
    [0, 1, 'A'],
    [1, 0, 'Vorrei uscire in giardino con te'],
  ] as const) {
    await user.press(emptyCell(row, column));
    await user.type(screen.getByLabelText(t('cardLabelField')), label);
    await user.press(screen.getByRole('button', { name: t('addAction') }));
    expect(await screen.findByRole('button', { name: label })).toBeOnTheScreen();
  }

  expect(storedGrid(files).cards).toHaveLength(5);
});

test('changing a card changes its label only: same identity, same cell', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();

  await user.press(screen.getByRole('button', { name: 'Sì' }));
  expect(screen.getByRole('header', { name: t('editCardTitle') })).toBeOnTheScreen();
  const field = screen.getByLabelText(t('cardLabelField'));
  expect(field).toHaveDisplayValue('Sì');
  await user.clear(field);
  await user.type(field, 'Sì, grazie');
  await user.press(screen.getByRole('button', { name: t('saveAction') }));

  expect(await screen.findByRole('button', { name: 'Sì, grazie' })).toBeOnTheScreen();
  expect(storedGrid(files).cards).toContainEqual({
    id: idNumber(2),
    label: 'Sì, grazie',
    row: 0,
    column: 0,
    imageId: null,
  });
});

test('deleting a card asks first; cancelling keeps it, confirming leaves an empty cell', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();

  await user.press(screen.getByRole('button', { name: 'No' }));
  await user.press(screen.getByRole('button', { name: t('deleteCardAction') }));

  const { title, message, buttons } = lastAlert();
  expect(title).toBe(t('deleteCardTitle'));
  expect(message).toBe(t('deleteCardBody')('No'));
  expect(buttons).toEqual([
    expect.objectContaining({ text: t('cancel'), style: 'cancel' }),
    expect.objectContaining({ text: t('deleteAction'), style: 'destructive' }),
  ]);
  await answerAlert(t('cancel'));
  expect(writes(files)).toEqual([]);
  expect(screen.getByLabelText(t('cardLabelField'))).toHaveDisplayValue('No');

  await user.press(screen.getByRole('button', { name: t('deleteCardAction') }));
  await answerAlert(t('deleteAction'));

  expect(await screen.findByRole('button', { name: t('emptyCellName')(2, 2) })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'No' })).not.toBeOnTheScreen();
  expect(storedGrid(files).cards.map(c => c.id)).not.toContain(idNumber(4));
  expect(storedGrid(files).cards).toHaveLength(2);
});

test('a blank label is refused with a message; nothing is written', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();

  await user.press(emptyCell(0, 1));
  await user.type(screen.getByLabelText(t('cardLabelField')), '  ');
  await user.press(screen.getByRole('button', { name: t('addAction') }));

  expect(screen.getByText(t('cardLabelBlank'))).toBeOnTheScreen();
  expect(writes(files)).toEqual([]);
});

test('a label over the limit is refused and kept in full', async () => {
  const { files } = await renderEditor();
  const user = userEvent.setup();
  const long = 'parola '.repeat(80).trim() + ' finale';

  await user.press(emptyCell(0, 1));
  // Typing 500 characters one by one is slow: change the text at once.
  await fireEvent.changeText(screen.getByLabelText(t('cardLabelField')), long);
  await user.press(screen.getByRole('button', { name: t('addAction') }));

  expect(long.length).toBeGreaterThan(MAX_CARD_LABEL_LENGTH);
  expect(
    screen.getByText(t('cardLabelTooLong')(MAX_CARD_LABEL_LENGTH)),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText(t('cardLabelField'))).toHaveDisplayValue(long);
  expect(writes(files)).toEqual([]);
});

test('a label at the limit is saved in full', async () => {
  const { files } = await renderEditor();
  const user = userEvent.setup();
  const label = 'a'.repeat(MAX_CARD_LABEL_LENGTH);

  await user.press(emptyCell(0, 1));
  await fireEvent.changeText(screen.getByLabelText(t('cardLabelField')), label);
  await user.press(screen.getByRole('button', { name: t('addAction') }));

  await waitFor(() => expect(storedGrid(files).cards).toHaveLength(4));
  expect(storedGrid(files).cards.map(c => c.label)).toContain(label);
});

test('cancelling discards the draft on request and writes nothing', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();

  await user.press(screen.getByRole('button', { name: 'Sì' }));
  await user.type(screen.getByLabelText(t('cardLabelField')), ' forse');
  await user.press(screen.getByRole('button', { name: t('cancel') }));

  expect(
    screen.queryByRole('header', { name: t('editCardTitle') }),
  ).not.toBeOnTheScreen();
  expect(writes(files)).toEqual([]);
  expect(screen.getByRole('button', { name: 'Sì' })).toBeOnTheScreen();
});

test('a failed save keeps the sheet open with the draft and says so', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();
  files.planWrite('current', { result: 'failed' });

  await user.press(emptyCell(0, 1));
  await user.type(screen.getByLabelText(t('cardLabelField')), 'Acqua');
  await user.press(screen.getByRole('button', { name: t('addAction') }));

  expect(await screen.findByText(t('saveFailed'))).toBeOnTheScreen();
  expect(screen.getByLabelText(t('cardLabelField'))).toHaveDisplayValue('Acqua');
  expect(screen.getByRole('header', { name: t('newCardTitle') })).toBeOnTheScreen();
  expect(storedGrid(files).cards).toHaveLength(3);
});

test('a deletion whose outcome is unknown and not applied keeps the card and says so', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();
  files.planWrite('current', { result: 'unknown', applied: false });

  await user.press(screen.getByRole('button', { name: 'No' }));
  await user.press(screen.getByRole('button', { name: t('deleteCardAction') }));
  await answerAlert(t('deleteAction'));

  expect(await screen.findByText(t('saveNotApplied'))).toBeOnTheScreen();
  expect(storedGrid(files).cards).toHaveLength(3);
});

test('while a save is checked, the editor says so and no change can start', async () => {
  const user = userEvent.setup();
  const { files } = await renderEditor();
  files.planWrite('current', { result: 'unknown', applied: true });
  await user.press(emptyCell(0, 1));
  await user.type(screen.getByLabelText(t('cardLabelField')), 'Acqua');
  files.hold();

  await user.press(screen.getByRole('button', { name: t('addAction') }));
  await waitFor(() => expect(files.waitingCalls).toBe(1));
  await act(async () => {
    files.release();
  });

  expect(await screen.findByText(t('checkingSave'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('addAction') })).toBeDisabled();

  await act(async () => {
    files.resume();
  });
  expect(await screen.findByRole('button', { name: 'Acqua' })).toBeOnTheScreen();
  expect(screen.queryByText(t('checkingSave'))).not.toBeOnTheScreen();
});

test('"Le mie griglie" leaves the editor', async () => {
  const user = userEvent.setup();
  const { onHome, onDone } = await renderEditor();

  const back = screen.getByRole('button', { name: t('backToHome') });
  expect(back).toHaveProp('accessibilityHint', t('backToHomeHint'));
  await user.press(back);

  expect(onHome).toHaveBeenCalledTimes(1);
  expect(onDone).not.toHaveBeenCalled();
});

test('M3A: retry disappears when a formerly empty destination becomes occupied', async () => {
  const { files, store } = await renderEditor();
  const press = (name: string) =>
    fireEvent.press(screen.getByRole('button', { name }));
  await press('Sì');
  await press('Sposta');
  await fireEvent.layout(screen.getByTestId('editor-grid'), {
    width: 1200,
    height: 700,
  });
  files.planWrite('current', { result: 'failed' });
  await press('Sposta qui, riga 2, colonna 3');
  await screen.findByText(t('saveFailed'));
  expect(screen.getByRole('button', { name: t('retry') })).toBeEnabled();
  await act(async () => {
    expect(
      await store.addCard(CASA, { row: 1, column: 2, label: 'Nuova' }),
    ).toMatchObject({ status: 'saved' });
  });
  expect(screen.queryByRole('button', { name: t('retry') })).toBeNull();
  expect(screen.getByText(t('saveConflict'))).toBeOnTheScreen();
  await press(t('cancel'));
  expect(storedGrid(files).cards[0]).toEqual(
    sampleDocument().grids[0].cards[0],
  );
  expect(writes(files)).toEqual(['write current', 'write current']);
});

describe('dragging a saved card', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  // The grid starts at (16, 200) in page coordinates. Touch close to
  // the top left of the source, not at its centre.
  function touch(x: number, y: number, end = false) {
    const point = {
      identifier: 0,
      locationX: x,
      locationY: y,
      pageX: x + 16,
      pageY: y + 200,
      timestamp: Date.now(),
      target: 1,
    };
    return {
      nativeEvent: {
        ...point,
        touches: end ? [] : [point],
        changedTouches: [point],
      },
      currentTarget: { measure: () => {} },
      persist: () => {},
    };
  }
  async function lift() {
    const app = await renderEditor();
    jest.useFakeTimers();
    await fireEvent(button('Sì'), 'responderGrant', touch(24, 35));
    await act(async () => {
      jest.advanceTimersByTime(550);
    });
    expect(button('Sì')).toBeSelected();
    expect(button('Fine')).toBeDisabled();
    return app;
  }

  afterEach(() => {
    jest.useRealTimers();
  });

  const drag = (x: number, y: number) =>
    fireEvent(screen.getByTestId('editor-grid'), 'touchMove', touch(x, y));
  const drop = (x: number, y: number) =>
    fireEvent(screen.getByTestId('editor-grid'), 'touchEnd', touch(x, y, true));

  const selected = 'Sì, selezionata, riga 1, colonna 1. Annulla spostamento';
  const destination = 'Inserisci al posto di No, riga 2, colonna 2';
  async function selectFromSheet() {
    const app = await renderEditor();
    await fireEvent.press(button('Sì'));
    await fireEvent.press(button('Sposta'));
    await fireEvent.layout(screen.getByTestId('editor-grid'), {
      width: 1200,
      height: 700,
    });
    expect(button(selected)).toBeSelected();
    return app;
  }

  test('Sposta explains both actions and lets only the selected card follow the first touch', async () => {
    const { files } = await selectFromSheet();
    expect(
      screen.getByText(/Trascina la carta evidenziata o tocca/i),
    ).toBeVisible();
    await fireEvent(button(destination), 'touchStart', touch(450, 400));
    await drag(430, 50);
    await drop(430, 50);
    expect(writes(files)).toEqual([]);
    expect(button(selected)).toBeSelected();
    await fireEvent(button(selected), 'touchStart', touch(24, 35));
    expect(screen.getByText(/Rilascia la carta/)).toBeVisible();
    expect(button('Annulla')).toBeDisabled();
    expect(button('Le mie griglie')).toBeDisabled();
    expect(button(destination)).toBeDisabled();
    await drag(430, 400);
    expect(button('Inserisci al posto di No, riga 2, colonna 1')).toHaveStyle({
      left: 0,
      top: 356,
    });
    expect(writes(files)).toEqual([]);
    await drop(430, 400);
    expect(storedGrid(files).cards).toEqual([
      { ...sampleDocument().grids[0].cards[0], row: 1, column: 1 },
      { ...sampleDocument().grids[0].cards[1], column: 1 },
      { ...sampleDocument().grids[0].cards[2], column: 0 },
    ]);
    expect(writes(files)).toEqual(['write current']);
    expect(button('Fine')).toBeEnabled();
  });

  test('Sposta accepts an immediate drag to an empty cell and locks the drop until retry', async () => {
    const { files } = await selectFromSheet();
    files.planWrite('current', { result: 'late', applied: false });
    await fireEvent(button(selected), 'touchStart', touch(24, 35));
    await drag(850, 400);
    expect(button(destination)).toHaveStyle({ left: 404, top: 356 });
    await drop(850, 400);
    expect(screen.getByText(t('checkingSave'))).toBeVisible();
    for (const control of screen.getAllByRole('button')) {
      expect(control).toBeDisabled();
    }
    await act(async () => files.finishLate());
    await fireEvent(button(selected), 'touchStart', touch(24, 35));
    await drag(430, 400);
    await drop(430, 400);
    expect(writes(files)).toEqual(['write current']);
    expect(stored(files)).toEqual(sampleDocument());
    await fireEvent.press(button('Riprova'));
    expect(storedGrid(files).cards).toEqual([
      { ...sampleDocument().grids[0].cards[0], row: 1, column: 2 },
      ...sampleDocument().grids[0].cards.slice(1),
    ]);
    expect(writes(files)).toEqual(['write current', 'write current']);
  });

  test('an interrupted Sposta drag leaves the original selection ready for a destination tap', async () => {
    const { files } = await selectFromSheet();
    await fireEvent(button(selected), 'touchStart', touch(24, 35));
    await drag(430, 400);
    const copy = screen.getByTestId('editor-grid-lifted', {
      includeHiddenElements: true,
    });
    expect(copy).toHaveProp('accessibilityElementsHidden', true);
    expect(copy).toHaveStyle({
      transform: [{ translateX: 406 }, { translateY: 356 }],
    });
    await fireEvent(
      screen.getByTestId('editor-grid'),
      'touchCancel',
      touch(430, 400, true),
    );
    await drop(430, 400);
    expect(button(selected)).toBeSelected();
    expect(writes(files)).toEqual([]);
    await fireEvent.press(button('Sposta qui, riga 1, colonna 2'));
    expect(storedGrid(files).cards[0]).toMatchObject({ row: 0, column: 1 });
    expect(writes(files)).toEqual(['write current']);
  });

  test('a simple touch and release on the selected source still cancels Sposta', async () => {
    const { files } = await selectFromSheet();
    await fireEvent(button(selected), 'touchStart', touch(24, 35));
    await drop(24, 35);
    expect(button('Fine')).toBeEnabled();
    expect(writes(files)).toEqual([]);
  });

  test('live insertion crosses rows, changes target, then saves once on release', async () => {
    const { files } = await lift();
    await drag(430, 400);
    expect(button('Ho bisogno di una pausa')).toHaveStyle({
      left: 404,
      top: 0,
    });
    expect(button('No')).toHaveStyle({ left: 0, top: 356 });
    expect(emptyCell(0, 0)).toBeOnTheScreen();
    await drag(850, 400);
    expect(button('Ho bisogno di una pausa')).toHaveStyle({
      left: 808,
      top: 0,
    });
    expect(button('No')).toHaveStyle({ left: 404, top: 356 });
    expect(writes(files)).toEqual([]);
    await drag(430, 400);
    await drop(430, 400);
    await drop(430, 400);
    expect(storedGrid(files).cards).toEqual([
      { ...sampleDocument().grids[0].cards[0], row: 1, column: 1 },
      { ...sampleDocument().grids[0].cards[1], column: 1 },
      { ...sampleDocument().grids[0].cards[2], column: 0 },
    ]);
    expect(writes(files)).toEqual(['write current']);
    expect(button('Fine')).toBeEnabled();
    expect(screen.queryByText(t('editCardTitle'))).toBeNull();
  });

  test.each(['source', 'outside', 'cancel', 'resize'])(
    '%s cancels the preview, including late release',
    async reason => {
      const { files } = await lift();
      await drag(430, 400);
      if (reason === 'cancel') {
        await fireEvent(
          screen.getByTestId('editor-grid'),
          'touchCancel',
          touch(430, 400, true),
        );
      } else if (reason === 'resize') {
        await fireEvent.layout(screen.getByTestId('editor-grid'), {
          width: 700,
          height: 1200,
        });
      } else {
        await drop(reason === 'source' ? 50 : -2, 35);
      }
      await drop(430, 400);
      expect(writes(files)).toEqual([]);
      expect(stored(files)).toEqual(sampleDocument());
      expect(button('Sì')).not.toBeSelected();
      expect(button('Fine')).toBeEnabled();
      expect(screen.queryByText(t('editCardTitle'))).toBeNull();
    },
  );

  test('keeps the lifted copy inside the grid even with an off-centre grip', async () => {
    await lift();
    await drag(1199, 699);
    const copy = screen.getByTestId('editor-grid-lifted', {
      includeHiddenElements: true,
    });
    expect(copy).toHaveStyle({
      transform: [{ translateX: 808 }, { translateY: 356 }],
    });
    await drop(1199, 699);
    expect(button('Sì')).toHaveStyle({ left: 808, top: 356 });
  });

  test('Reduce Motion keeps live positions without scheduling animation', async () => {
    const animation = jest.spyOn(LayoutAnimation, 'configureNext');
    jest
      .mocked(AccessibilityInfo.isReduceMotionEnabled)
      .mockResolvedValueOnce(true);
    try {
      const { files } = await lift();
      await drag(430, 400);
      expect(button('No')).toHaveStyle({ left: 0, top: 356 });
      expect(animation).not.toHaveBeenCalled();
      expect(writes(files)).toEqual([]);
    } finally {
      animation.mockRestore();
    }
  });

  test('a newly occupied target invalidates the preview before the next release', async () => {
    const { files, store } = await lift();
    await drag(850, 400);
    await act(async () => {
      await store.addCard(CASA, { row: 1, column: 2, label: 'Altra' });
    });
    await drop(850, 400);
    expect(button('Altra')).toHaveStyle({ left: 808, top: 356 });
    expect(button('Sì')).toHaveStyle({ left: 0, top: 0 });
    expect(writes(files)).toEqual(['write current']);
  });

  test('checking a drop locks every action and never resubmits automatically', async () => {
    const { files } = await lift();
    files.planWrite('current', { result: 'late', applied: false });
    await drop(430, 400);
    expect(screen.getByText(t('checkingSave'))).toBeOnTheScreen();
    for (const control of screen.getAllByRole('button')) {
      expect(control).toBeDisabled();
    }
    await act(async () => files.finishLate());
    expect(writes(files)).toEqual(['write current']);
    expect(stored(files)).toEqual(sampleDocument());
    await fireEvent.press(button('Riprova'));
    expect(writes(files)).toEqual(['write current', 'write current']);
    expect(storedGrid(files).cards[0]).toMatchObject({ row: 1, column: 1 });
  });

  test('a failed drop can be retried only while the whole interval still matches', async () => {
    const { files, store } = await lift();
    files.planWrite('current', { result: 'failed' });
    await drop(430, 400);
    expect(screen.getByText(t('saveFailed'))).toBeOnTheScreen();
    expect(button('Riprova')).toBeEnabled();
    await act(async () => {
      await store.editCard(CASA, idNumber(3), 'Altra');
    });
    expect(screen.getByText(t('saveConflict'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Riprova' })).toBeNull();
    expect(writes(files)).toEqual(['write current', 'write current']);
  });
});
