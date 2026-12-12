/**
 * @format
 */

import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { StyleSheet, useColorScheme } from 'react-native';
import VoxTactaApp from '../App';
import { App } from '../src/app/App';
import { demoGrids } from '../src/app/demo/demoGrids';
import { t } from '../src/i18n';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';
import { themes, typography } from '../src/ui/tokens';

const mockedColorScheme = jest.mocked(useColorScheme);

afterEach(() => {
  mockedColorScheme.mockReset();
  mockedColorScheme.mockReturnValue('light');
});

function demoGrid(rows: number, columns: number) {
  const grid = demoGrids.find(
    candidate => candidate.rows === rows && candidate.columns === columns,
  );
  if (!grid) {
    throw new Error(`No ${rows} x ${columns} demonstration grid`);
  }
  return grid;
}

/** The app with the in-memory Speaker. */
async function renderApp(speaker = new FakeSpeaker()) {
  const view = await render(<App speaker={speaker} />);
  return { speaker, ...view };
}

// The grid lays its cells out in the area it measures; Jest has no layout
// engine, so the tests report a landscape content area.
async function measureGrid() {
  await fireEvent.layout(screen.getByTestId('communication-grid'), {
    width: 1300,
    height: 800,
  });
}

test('renders the communication screen with the demonstration grids instead of the starter screen', async () => {
  await render(<VoxTactaApp />);

  // getBy* fails on zero or multiple matches: the screen renders exactly once.
  expect(screen.getByTestId('communication-screen')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', {
      name: 'Griglia di prova: 4 righe, 6 colonne',
    }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Welcome to React Native')).not.toBeOnTheScreen();
});

test('gives the grid the screen: no title, description or label above it', async () => {
  await renderApp();

  expect(screen.queryByRole('header')).not.toBeOnTheScreen();
  expect(screen.queryByText('VoxTacta')).not.toBeOnTheScreen();
  expect(screen.queryByText(/Anteprima del design/)).not.toBeOnTheScreen();
  expect(screen.queryByText('Griglia di prova')).not.toBeOnTheScreen();
  // The only controls besides the cards are the three format buttons, whose
  // visible text is the format alone.
  for (const format of ['2 × 3', '4 × 6', '6 × 6']) {
    expect(screen.getByText(format)).toBeOnTheScreen();
  }
});

test('shows the 4 x 6 grid with text cards, image cards and empty cells', async () => {
  const grid = demoGrid(4, 6);
  await renderApp();
  await measureGrid();

  expect(
    screen.getByRole('button', {
      name: 'Griglia di prova: 4 righe, 6 colonne',
    }),
  ).toBeSelected();
  // Each card is exactly one button named by its label.
  expect(
    screen.getAllByRole('button', { name: /^(?!Griglia di prova)/ }),
  ).toHaveLength(grid.cards.length);
  for (const card of grid.cards) {
    expect(screen.getByRole('button', { name: card.label })).toBeOnTheScreen();
  }
  expect(grid.cards.some(card => card.image)).toBe(true);
  expect(grid.cards.some(card => !card.image)).toBe(true);
  expect(
    screen.getAllByTestId('communication-card-image', {
      includeHiddenElements: true,
    }),
  ).toHaveLength(grid.cards.filter(card => card.image).length);
  expect(
    screen.getAllByTestId(/^communication-grid-empty-/, {
      includeHiddenElements: true,
    }),
  ).toHaveLength(grid.rows * grid.columns - grid.cards.length);
});

test('switches to another demonstration grid', async () => {
  const user = userEvent.setup();
  const grid = demoGrid(6, 6);
  await renderApp();
  await measureGrid();

  await user.press(
    screen.getByRole('button', {
      name: 'Griglia di prova: 6 righe, 6 colonne',
    }),
  );
  await measureGrid();

  expect(
    screen.getByRole('button', {
      name: 'Griglia di prova: 6 righe, 6 colonne',
    }),
  ).toBeSelected();
  expect(
    screen.getByRole('button', {
      name: 'Griglia di prova: 4 righe, 6 colonne',
    }),
  ).not.toBeSelected();
  for (const card of grid.cards) {
    expect(screen.getByRole('button', { name: card.label })).toBeOnTheScreen();
  }
  expect(
    screen.getAllByTestId(/^communication-grid-empty-/, {
      includeHiddenElements: true,
    }),
  ).toHaveLength(grid.rows * grid.columns - grid.cards.length);
});

test('larger cells show larger labels: 2 x 3 above 4 x 6, 4 x 6 above 6 x 6', async () => {
  const user = userEvent.setup();
  await renderApp();
  const sizeOfSi = async (rows: number, columns: number) => {
    await user.press(
      screen.getByRole('button', {
        name: `Griglia di prova: ${rows} righe, ${columns} colonne`,
      }),
    );
    await measureGrid();
    return StyleSheet.flatten(screen.getByText('Sì').props.style).fontSize;
  };

  const large = await sizeOfSi(2, 3);
  const medium = await sizeOfSi(4, 6);
  const small = await sizeOfSi(6, 6);

  // "Sì" is in every demonstration grid and fits at its grid's base size.
  expect(large).toBeGreaterThanOrEqual(2 * typography.cardLabel.fontSize);
  expect(medium).toBeLessThan(large ?? 0);
  expect(small).toBeLessThan(medium ?? 0);
});

test('follows the system appearance, including changes while running', async () => {
  mockedColorScheme.mockReturnValue('dark');
  const { speaker, rerender } = await renderApp();
  await measureGrid();

  expect(screen.getByTestId('communication-screen')).toHaveStyle({
    backgroundColor: themes.dark.colors.app.background,
  });
  expect(screen.getByText('2 × 3')).toHaveStyle({
    color: themes.dark.colors.app.accent,
  });
  expect(screen.getByRole('button', { name: 'Sì' })).toHaveStyle({
    backgroundColor: themes.dark.colors.card.surface,
  });

  mockedColorScheme.mockReturnValue('light');
  await rerender(<App speaker={speaker} />);

  expect(screen.getByTestId('communication-screen')).toHaveStyle({
    backgroundColor: themes.light.colors.app.background,
  });
  expect(screen.getByRole('button', { name: 'Sì' })).toHaveStyle({
    backgroundColor: themes.light.colors.card.surface,
  });
});

test('a card of the demonstration grid speaks its label through the composition root', async () => {
  const user = userEvent.setup();
  const { speaker } = await renderApp();
  await measureGrid();

  await user.press(
    screen.getByRole('button', { name: 'Ho bisogno di una pausa' }),
  );

  expect(speaker.requests).toHaveLength(1);
  expect(speaker.requests[0]).toMatchObject({
    text: 'Ho bisogno di una pausa',
    language: 'it-IT',
  });
});

test('the format buttons are Italian interface strings from the catalog', async () => {
  await renderApp();

  for (const grid of demoGrids) {
    expect(
      screen.getByRole('button', {
        name: t('demoGridName')(grid.rows, grid.columns),
      }),
    ).toHaveTextContent(t('demoGridFormat')(grid.rows, grid.columns));
  }
});

// Jest has no VoxSpeech module: the app's own native Speaker must then report
// a failure, never pretend to speak.
test('the registered app speaks through the native module, and reports its absence', async () => {
  const user = userEvent.setup();
  await render(<VoxTactaApp />);
  await measureGrid();

  await user.press(screen.getByRole('button', { name: 'Acqua' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    t('speechErrorGeneric'),
  );
  expect(screen.getByRole('button', { name: 'Acqua' })).toHaveStyle({
    backgroundColor: themes.light.colors.card.surface,
  });
});
