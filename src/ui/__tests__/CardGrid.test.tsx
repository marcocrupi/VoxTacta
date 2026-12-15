/**
 * @format
 */

import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from '@testing-library/react-native';
import { DeviceEventEmitter, Dimensions, StyleSheet } from 'react-native';
import { CardGrid, type GridCard } from '../CardGrid';
import { computeGridGeometry, RECOMMENDED_CELL_SIZE } from '../gridGeometry';
import { baseLabelSize, cardLabelArea, labelLineHeight } from '../labelSizing';
import { cardLabelSizing, layout, typography } from '../tokens';

const image = { uri: 'file:///synthetic/mela.png' };

// A 3 x 4 grid with five cards and seven empty cells. The array order is
// deliberately not the reading order.
const cards: GridCard[] = [
  { key: 'c-basta', row: 2, column: 3, label: 'Basta' },
  { key: 'c-si', row: 0, column: 0, label: 'Sì' },
  { key: 'c-mela', row: 1, column: 1, label: 'Mela', image },
  { key: 'c-no', row: 0, column: 2, label: 'No' },
  { key: 'c-aiuto', row: 2, column: 0, label: 'Aiuto' },
];
const ROWS = 3;
const COLUMNS = 4;
const GRID = 'grid';
const WORDS = 'card-words-probe';
const LABEL = 'card-label-probe';

function frameOf(
  viewport: { width: number; height: number },
  row: number,
  column: number,
) {
  const geometry = computeGridGeometry({
    rows: ROWS,
    columns: COLUMNS,
    viewport,
    gap: layout.gridGap,
  });
  const cell = geometry.cells[row * COLUMNS + column];
  return {
    position: 'absolute',
    left: cell.x,
    top: cell.y,
    width: cell.width,
    height: cell.height,
  } as const;
}

async function renderGrid(onCardPress?: (key: string) => void) {
  await render(
    <CardGrid
      rows={ROWS}
      columns={COLUMNS}
      cards={cards}
      onCardPress={onCardPress}
      testID={GRID}
    />,
  );
}

async function measureGrid(width: number, height: number) {
  await fireEvent.layout(screen.getByTestId(GRID), { width, height });
}

function measureLayer() {
  return screen.getByTestId(`${GRID}-measure`, { includeHiddenElements: true });
}

function emptyCells() {
  return screen.queryAllByTestId(/^grid-empty-/, {
    includeHiddenElements: true,
  });
}

/** The font size of the label that a card shows. */
function labelSizeOf(label: string): number {
  return (
    StyleSheet.flatten(screen.getByText(label).props.style).fontSize ?? NaN
  );
}

function expectLabelSize(label: string, size: number) {
  const style = StyleSheet.flatten(screen.getByText(label).props.style);
  expect(style.fontSize).toBeCloseTo(size, 6);
  expect(style.lineHeight).toBeCloseTo(labelLineHeight(size), 6);
}

test('lays cards out only in the measured content area', async () => {
  await renderGrid();
  expect(screen.queryAllByRole('button')).toHaveLength(0);

  await measureGrid(1000, 600);

  expect(screen.getAllByRole('button')).toHaveLength(cards.length);
});

test('places every card at the frame of its own coordinate', async () => {
  const viewport = { width: 1000, height: 600 };
  await renderGrid();
  await measureGrid(viewport.width, viewport.height);

  for (const card of cards) {
    expect(screen.getByRole('button', { name: card.label })).toHaveStyle(
      frameOf(viewport, card.row, card.column),
    );
  }
});

test('reads the cards in row-major order, whatever the input order', async () => {
  await renderGrid();
  await measureGrid(1000, 600);

  // Queries return elements in tree order, which assistive technology
  // follows when it moves through the grid.
  const buttons = screen.getAllByRole('button');
  const readingOrder = ['Sì', 'No', 'Mela', 'Aiuto', 'Basta'];
  expect(buttons).toHaveLength(readingOrder.length);
  readingOrder.forEach((name, index) => {
    expect(buttons[index]).toHaveAccessibleName(name);
  });
});

test('keeps empty cells as visible, unreachable placeholders at their coordinates', async () => {
  const viewport = { width: 1000, height: 600 };
  await renderGrid();
  await measureGrid(viewport.width, viewport.height);

  // Hidden from assistive technology: they have no action.
  expect(screen.queryAllByTestId(/^grid-empty-/)).toHaveLength(0);
  expect(emptyCells()).toHaveLength(ROWS * COLUMNS - cards.length);
  expect(
    screen.getByTestId('grid-empty-0-1', { includeHiddenElements: true }),
  ).toHaveStyle(frameOf(viewport, 0, 1));
  expect(
    screen.getByTestId('grid-empty-2-2', { includeHiddenElements: true }),
  ).toHaveStyle(frameOf(viewport, 2, 2));
  expect(
    screen.queryByTestId('grid-empty-0-0', { includeHiddenElements: true }),
  ).not.toBeOnTheScreen();
});

test('every cell stays inside the measured area whatever its size: nothing scrolls', async () => {
  await renderGrid();
  await measureGrid(1000, 600);

  for (const small of [
    { width: 200, height: 160 },
    { width: 40, height: 30 },
  ]) {
    await measureGrid(small.width, small.height);

    // Nothing hidden, nothing reordered, nothing out of view.
    expect(screen.getAllByRole('button')).toHaveLength(cards.length);
    expect(emptyCells()).toHaveLength(ROWS * COLUMNS - cards.length);
    for (const card of cards) {
      const frame = frameOf(small, card.row, card.column);
      expect(screen.getByRole('button', { name: card.label })).toHaveStyle(
        frame,
      );
      expect(frame.width).toBeGreaterThan(0);
      expect(frame.left + frame.width).toBeLessThanOrEqual(small.width + 1e-6);
      expect(frame.top + frame.height).toBeLessThanOrEqual(small.height + 1e-6);
    }
    // These areas are too small for the recommended size: the cells shrink
    // instead.
    expect(frameOf(small, 0, 0).width).toBeLessThan(RECOMMENDED_CELL_SIZE);
  }
  // The grid is a plain view, not a scroll container.
  expect(screen.getByTestId(GRID).type).toBe('View');
});

describe('label sizes', () => {
  // 1000 x 600 gives 241 x 192 pt cells.
  const viewport = { width: 1000, height: 600 };
  const cell = frameOf(viewport, 0, 0);
  const textArea = cardLabelArea(cell, false);
  const imageArea = cardLabelArea(cell, true);
  const base = baseLabelSize(cell);
  const probesOf = (key: string) =>
    within(
      screen.getByTestId(`${GRID}-measure-${key}`, {
        includeHiddenElements: true,
      }),
    );
  const wordsOf = (key: string) =>
    probesOf(key).getByTestId(WORDS, { includeHiddenElements: true });
  const labelOf = (key: string) =>
    probesOf(key).getByTestId(LABEL, { includeHiddenElements: true });
  // The size after a word of the given width did not fit at `size`.
  const afterWidth = (size: number, width: number) =>
    size * Math.min(cardLabelSizing.maxShrinkStep, textArea.width / width);

  test('every label starts at the base size of its cells, above the card label style', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    expect(base).toBeGreaterThan(typography.cardLabel.fontSize);
    for (const card of cards) {
      expectLabelSize(card.label, base);
    }
  });

  test('larger cells get larger labels, smaller cells smaller ones', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);
    const medium = labelSizeOf('Sì');

    await measureGrid(2000, 1200);
    const large = labelSizeOf('Sì');
    await measureGrid(500, 300);
    const small = labelSizeOf('Sì');

    expect(large).toBeGreaterThan(medium * 1.5);
    expect(small).toBeLessThan(medium);
    expect(large).toBeCloseTo(
      baseLabelSize(frameOf({ width: 2000, height: 1200 }, 0, 0)),
      6,
    );
    expect(small).toBeCloseTo(
      baseLabelSize(frameOf({ width: 500, height: 300 }, 0, 0)),
      6,
    );
  });

  test('the probes measure each label at the size its card shows, at the width of its label area', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    for (const key of ['c-aiuto', 'c-mela']) {
      expect(wordsOf(key)).toHaveStyle({ fontSize: base });
      expect(labelOf(key)).toHaveStyle({ fontSize: base });
      expect(
        probesOf(key).getByTestId(`${LABEL}-box`, {
          includeHiddenElements: true,
        }),
      ).toHaveStyle({ width: textArea.width });
    }

    await fireEvent.layout(wordsOf('c-basta'), { width: 300, height: 60 });

    const shrunk = afterWidth(base, 300);
    expect(
      StyleSheet.flatten(wordsOf('c-basta').props.style).fontSize,
    ).toBeCloseTo(shrunk, 6);
    expect(
      StyleSheet.flatten(labelOf('c-basta').props.style).fontSize,
    ).toBeCloseTo(shrunk, 6);
  });

  test('labels keep their size while they fit', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    await fireEvent.layout(wordsOf('c-basta'), { width: 80, height: 28 });
    await fireEvent.layout(labelOf('c-basta'), { width: 80, height: 60 });
    await fireEvent.layout(wordsOf('c-mela'), { width: 80, height: 28 });
    await fireEvent.layout(labelOf('c-mela'), {
      width: 80,
      height: Math.floor(imageArea.height),
    });

    for (const card of cards) {
      expectLabelSize(card.label, base);
    }
  });

  test('a word too wide for its cell shrinks that label alone; the others keep their size', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    // An unusually long word: "Basta" now needs 300 pt.
    const probe = wordsOf('c-basta');
    await fireEvent.layout(probe, { width: 300, height: 60 });
    const first = afterWidth(base, 300);
    expectLabelSize('Basta', first);
    // New probes measure the new size, so their first layout is always
    // reported.
    expect(wordsOf('c-basta')).not.toBe(probe);
    for (const label of ['Sì', 'No', 'Aiuto', 'Mela']) {
      expectLabelSize(label, base);
    }

    // Smaller type is not exactly proportional: measured again at its new
    // size, the word is still 10 pt too wide, so it shrinks again.
    const stillWide = Math.ceil(textArea.width) + 10;
    await fireEvent.layout(wordsOf('c-basta'), {
      width: stillWide,
      height: 30,
    });
    expectLabelSize('Basta', afterWidth(first, stillWide));
    expectLabelSize('Aiuto', base);

    // Its text and name are complete, and the cell keeps its frame.
    const button = screen.getByRole('button', { name: 'Basta' });
    expect(within(button).getByText('Basta')).toBeOnTheScreen();
    expect(button).toHaveStyle(frameOf(viewport, 2, 3));
  });

  test('when most labels of a group need a smaller size, the whole group shares it', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    // Four text cards: at least three must fit at their common size.
    await fireEvent.layout(wordsOf('c-si'), { width: 260, height: 30 });
    const si = afterWidth(base, 260);
    await fireEvent.layout(wordsOf('c-no'), { width: 340, height: 30 });
    const no = afterWidth(base, 340);
    // Two of four labels are too wide: the larger of their sizes is shared.
    expectLabelSize('Sì', si);
    expectLabelSize('No', no);
    expectLabelSize('Aiuto', si);
    expectLabelSize('Basta', si);

    // Measured at that size, "Aiuto" needs half of it.
    await fireEvent.layout(wordsOf('c-aiuto'), {
      width: Math.ceil(textArea.width * 2),
      height: 30,
    });
    const aiuto = afterWidth(si, Math.ceil(textArea.width * 2));

    // Three of four would not fit at the size of "Sì": the group now shares
    // the size of "No", "Basta" included, and "Aiuto" shrinks on its own.
    expectLabelSize('Sì', no);
    expectLabelSize('No', no);
    expectLabelSize('Basta', no);
    expectLabelSize('Aiuto', aiuto);
    expect(aiuto).toBeLessThan(no);
    // The image card is in another group and keeps its size.
    expectLabelSize('Mela', base);
  });

  test('an image card fits its label below the picture, in a group of its own', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    // This height would fit a text card but not the room below the picture.
    const height = Math.ceil(imageArea.height) + 10;
    expect(height).toBeLessThan(textArea.height);
    await fireEvent.layout(wordsOf('c-mela'), { width: 60, height: 28 });
    await fireEvent.layout(labelOf('c-mela'), {
      width: textArea.width,
      height,
    });

    expectLabelSize(
      'Mela',
      base * Math.min(0.98, Math.sqrt(imageArea.height / height)),
    );
    for (const label of ['Sì', 'No', 'Aiuto', 'Basta']) {
      expectLabelSize(label, base);
    }
  });

  test('a label taller than its area shrinks once its words are known to fit, whatever the order of the reports', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    // "Aiuto" needs twice its area. Its height counts once its words are
    // known to fit at the same size.
    await fireEvent.layout(labelOf('c-aiuto'), {
      width: textArea.width,
      height: Math.ceil(textArea.height * 2),
    });
    expectLabelSize('Aiuto', base);
    await fireEvent.layout(wordsOf('c-aiuto'), { width: 60, height: 28 });
    const first =
      base * Math.sqrt(textArea.height / Math.ceil(textArea.height * 2));
    expectLabelSize('Aiuto', first);

    // Just over its area at the new size: the step is still at least 2 %.
    await fireEvent.layout(wordsOf('c-aiuto'), { width: 50, height: 20 });
    await fireEvent.layout(labelOf('c-aiuto'), {
      width: textArea.width,
      height: Math.ceil(textArea.height) + 1,
    });
    expectLabelSize('Aiuto', first * 0.98);
    expectLabelSize('Sì', base);
  });

  test('a height measured while a word is broken across lines is ignored', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    // At its size "Basta" is wider than its cell, so its label probe breaks
    // the word and reports a height far beyond its area. Only the width
    // counts.
    await fireEvent.layout(labelOf('c-basta'), {
      width: textArea.width,
      height: Math.ceil(textArea.height * 10),
    });
    await fireEvent.layout(wordsOf('c-basta'), { width: 300, height: 60 });

    expectLabelSize('Basta', afterWidth(base, 300));
  });

  test('shrinking stops at the technical minimum size, keeping the full label', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);

    await fireEvent.layout(wordsOf('c-basta'), {
      width: 1_000_000,
      height: 60,
    });
    expectLabelSize('Basta', cardLabelSizing.minFontSize);

    // Still too wide at the minimum: nothing changes and nothing is measured
    // again, so the fit ends.
    const probe = wordsOf('c-basta');
    await fireEvent.layout(probe, { width: 1_000_000, height: 60 });
    expectLabelSize('Basta', cardLabelSizing.minFontSize);
    expect(wordsOf('c-basta')).toBe(probe);
    expect(screen.getByRole('button', { name: 'Basta' })).toBeOnTheScreen();
    expectLabelSize('Aiuto', base);
  });

  test('a new area starts the fit again from its base size, with fresh probes', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);
    await fireEvent.layout(wordsOf('c-aiuto'), { width: 300, height: 28 });
    expect(labelSizeOf('Aiuto')).toBeLessThan(base);
    const before = labelOf('c-aiuto');

    await measureGrid(1000, 610);

    const next = baseLabelSize(frameOf({ width: 1000, height: 610 }, 0, 0));
    expectLabelSize('Aiuto', next);
    // New probes, so their first layout is reported even when it equals an
    // earlier one.
    expect(labelOf('c-aiuto')).not.toBe(before);
  });

  test('a new text size starts the fit again from the base size, with fresh probes', async () => {
    await renderGrid();
    await measureGrid(viewport.width, viewport.height);
    await fireEvent.layout(wordsOf('c-basta'), { width: 300, height: 60 });
    expect(labelSizeOf('Basta')).toBeLessThan(base);
    const before = wordsOf('c-basta');

    // iOS reports a new Dynamic Type size as new window metrics.
    const window = Dimensions.get('window');
    const screenMetrics = Dimensions.get('screen');
    try {
      await act(() => {
        DeviceEventEmitter.emit('didUpdateDimensions', {
          window: { ...window, fontScale: window.fontScale * 2 },
          screen: screenMetrics,
        });
      });

      expectLabelSize('Basta', base);
      expect(wordsOf('c-basta')).not.toBe(before);
    } finally {
      await act(() => {
        DeviceEventEmitter.emit('didUpdateDimensions', {
          window,
          screen: screenMetrics,
        });
      });
    }
  });

  test('resizing and fitting never change the grid configuration', async () => {
    const original = JSON.parse(JSON.stringify(cards));
    const frozen = Object.freeze(
      cards.map(card =>
        Object.freeze({
          ...card,
          // The only image of the fixture.
          image: card.image ? Object.freeze({ ...image }) : undefined,
        }),
      ),
    );
    await render(
      <CardGrid rows={ROWS} columns={COLUMNS} cards={frozen} testID={GRID} />,
    );
    await measureGrid(viewport.width, viewport.height);
    await fireEvent.layout(wordsOf('c-basta'), { width: 300, height: 60 });
    await measureGrid(200, 160);
    const last = { width: 2000, height: 1200 };
    await measureGrid(last.width, last.height);

    expect(JSON.parse(JSON.stringify(frozen))).toEqual(original);
    for (const card of frozen) {
      expect(screen.getByRole('button', { name: card.label })).toHaveStyle(
        frameOf(last, card.row, card.column),
      );
    }
  });
});

test('measures every label in one invisible layer that assistive technology and touch never reach', async () => {
  await renderGrid();

  // Hidden from assistive technology, never drawn and never touched.
  expect(screen.queryByTestId(`${GRID}-measure`)).not.toBeOnTheScreen();
  expect(measureLayer()).toHaveStyle({
    position: 'absolute',
    opacity: 0,
    pointerEvents: 'none',
  });

  await measureGrid(1000, 600);

  // Two probes per card, and none inside a card; each card is read once.
  for (const id of [WORDS, LABEL]) {
    expect(
      within(measureLayer()).getAllByTestId(id, {
        includeHiddenElements: true,
      }),
    ).toHaveLength(cards.length);
  }
  expect(screen.getAllByRole('button')).toHaveLength(cards.length);
  for (const card of cards) {
    const button = screen.getByRole('button', { name: card.label });
    for (const id of [WORDS, LABEL]) {
      expect(
        within(button).queryAllByTestId(id, { includeHiddenElements: true }),
      ).toHaveLength(0);
    }
    expect(screen.getAllByText(card.label)).toHaveLength(1);
  }
});

test('pressing a card reports its key', async () => {
  const onCardPress = jest.fn();
  const user = userEvent.setup();
  await renderGrid(onCardPress);
  await measureGrid(1000, 600);

  await user.press(screen.getByRole('button', { name: 'Mela' }));

  expect(onCardPress).toHaveBeenCalledTimes(1);
  expect(onCardPress).toHaveBeenCalledWith('c-mela');
});

test('shows the speaking card by its key, changing no frame, label size or name', async () => {
  const viewport = { width: 1000, height: 600 };
  const grid = (speakingCardKey: string | null) => (
    <CardGrid
      rows={ROWS}
      columns={COLUMNS}
      cards={cards}
      speakingCardKey={speakingCardKey}
      testID={GRID}
    />
  );
  const { rerender } = await render(grid(null));
  await measureGrid(viewport.width, viewport.height);
  const sizes = new Map(cards.map(card => [card.key, labelSizeOf(card.label)]));
  const surface = (label: string) =>
    StyleSheet.flatten(screen.getByRole('button', { name: label }).props.style)
      .backgroundColor;
  const resting = surface('Mela');

  await rerender(grid('c-mela'));

  const speaking = surface('Mela');
  expect(speaking).not.toBe(resting);
  for (const card of cards) {
    const button = screen.getByRole('button', { name: card.label });
    expect(button).toHaveStyle(frameOf(viewport, card.row, card.column));
    expect(labelSizeOf(card.label)).toBe(sizes.get(card.key));
    if (card.key !== 'c-mela') {
      expect(surface(card.label)).toBe(resting);
    }
  }
  expect(emptyCells()).toHaveLength(ROWS * COLUMNS - cards.length);

  await rerender(grid('no-such-card'));

  expect(surface('Mela')).toBe(resting);
});

describe('cards that cannot be laid out are rejected, never hidden', () => {
  beforeEach(() => {
    // React reports the render error on the console as well.
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test.each([
    ['a row outside the grid', { key: 'x', row: ROWS, column: 0, label: 'X' }],
    [
      'a column outside the grid',
      { key: 'x', row: 0, column: COLUMNS, label: 'X' },
    ],
    ['a negative coordinate', { key: 'x', row: -1, column: 0, label: 'X' }],
    ['a fractional coordinate', { key: 'x', row: 0.5, column: 1, label: 'X' }],
    ['an occupied cell', { key: 'x', row: 0, column: 0, label: 'X' }],
    ['a repeated key', { key: 'c-si', row: 1, column: 0, label: 'X' }],
  ])('%s', async (_case, extra: GridCard) => {
    await expect(
      render(
        <CardGrid rows={ROWS} columns={COLUMNS} cards={[...cards, extra]} />,
      ),
    ).rejects.toThrow();
  });
});

describe('editing: actionable empty cells', () => {
  const emptyCell = (onPress: (row: number, column: number) => void) => ({
    name: (row: number, column: number) => `Vuota ${row + 1}-${column + 1}`,
    hint: 'Aggiunge una carta',
    text: '+',
    onPress,
  });

  async function renderEditableGrid(
    onEmptyCellPress = jest.fn(),
    onCardPress = jest.fn(),
  ) {
    await render(
      <CardGrid
        rows={ROWS}
        columns={COLUMNS}
        cards={cards}
        onCardPress={onCardPress}
        emptyCell={emptyCell(onEmptyCellPress)}
        cardAccessibilityHint="Modifica la carta"
        testID={GRID}
      />,
    );
    await measureGrid(1000, 600);
    return { onEmptyCellPress, onCardPress };
  }

  test('every empty cell is a named button, read in row-major order with the cards', async () => {
    await renderEditableGrid();

    const names = screen
      .getAllByRole('button')
      .map(button => button.props.accessibilityLabel);
    const expected: string[] = [];
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        const card = cards.find(c => c.row === row && c.column === column);
        expected.push(card ? card.label : `Vuota ${row + 1}-${column + 1}`);
      }
    }
    expect(names).toEqual(expected);
    expect(
      screen.getByRole('button', { name: 'Vuota 1-2' }),
    ).toHaveProp('accessibilityHint', 'Aggiunge una carta');
    expect(screen.getAllByText('+')).toHaveLength(ROWS * COLUMNS - cards.length);
  });

  test('an empty cell keeps the frame of its coordinate and reports it when pressed', async () => {
    const user = userEvent.setup();
    const { onEmptyCellPress, onCardPress } = await renderEditableGrid();

    const cell = screen.getByRole('button', { name: 'Vuota 3-3' });
    expect(cell).toHaveStyle(frameOf({ width: 1000, height: 600 }, 2, 2));
    await user.press(cell);

    expect(onEmptyCellPress).toHaveBeenCalledTimes(1);
    expect(onEmptyCellPress).toHaveBeenCalledWith(2, 2);
    expect(onCardPress).not.toHaveBeenCalled();
  });

  test('cards carry the hint of their action', async () => {
    await renderEditableGrid();

    expect(screen.getByRole('button', { name: 'Mela' })).toHaveProp('accessibilityHint', 
      'Modifica la carta',
    );
  });

  test('without an empty-cell action, cards have no hint', async () => {
    await renderGrid(jest.fn());
    await measureGrid(1000, 600);

    expect(screen.getByRole('button', { name: 'Mela' })).not.toHaveProp(
      'accessibilityHint',
      expect.anything(),
    );
  });
});
