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
import App from '../App';
import { demoGrids } from '../src/app/demo/demoGrids';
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

// The grid lays its cells out in the area it measures; Jest has no layout
// engine, so the tests report a landscape content area.
async function measureGrid() {
  await fireEvent.layout(screen.getByTestId('demo-grid'), {
    width: 1300,
    height: 800,
  });
}

test('renders the design demonstration instead of the starter screen', async () => {
  await render(<App />);

  // getBy* fails on zero or multiple matches: the screen renders exactly once.
  expect(screen.getByTestId('demo-screen')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', {
      name: 'Griglia di prova: 4 righe, 6 colonne',
    }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Welcome to React Native')).not.toBeOnTheScreen();
});

test('gives the grid the screen: no title, description or label above it', async () => {
  await render(<App />);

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
  await render(<App />);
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
    screen.getAllByTestId(/^demo-grid-empty-/, { includeHiddenElements: true }),
  ).toHaveLength(grid.rows * grid.columns - grid.cards.length);
});

test('switches to another demonstration grid', async () => {
  const user = userEvent.setup();
  const grid = demoGrid(6, 6);
  await render(<App />);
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
    screen.getAllByTestId(/^demo-grid-empty-/, { includeHiddenElements: true }),
  ).toHaveLength(grid.rows * grid.columns - grid.cards.length);
});

test('larger cells show larger labels: 2 x 3 above 4 x 6, 4 x 6 above 6 x 6', async () => {
  const user = userEvent.setup();
  await render(<App />);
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
  const { rerender } = await render(<App />);
  await measureGrid();

  expect(screen.getByTestId('demo-screen')).toHaveStyle({
    backgroundColor: themes.dark.colors.app.background,
  });
  expect(screen.getByText('2 × 3')).toHaveStyle({
    color: themes.dark.colors.app.accent,
  });
  expect(screen.getByRole('button', { name: 'Sì' })).toHaveStyle({
    backgroundColor: themes.dark.colors.card.surface,
  });

  mockedColorScheme.mockReturnValue('light');
  await rerender(<App />);

  expect(screen.getByTestId('demo-screen')).toHaveStyle({
    backgroundColor: themes.light.colors.app.background,
  });
  expect(screen.getByRole('button', { name: 'Sì' })).toHaveStyle({
    backgroundColor: themes.light.colors.card.surface,
  });
});
