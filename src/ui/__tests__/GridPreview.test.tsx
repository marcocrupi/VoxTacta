/**
 * @format
 */

import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { GridPreview } from '../GridPreview';

const cards = [
  { key: 'a', row: 0, column: 0, label: 'Sì' },
  { key: 'b', row: 1, column: 2, label: 'Ho bisogno di una pausa lunga' },
];

async function renderPreview(rows = 2, columns = 3) {
  await render(
    <GridPreview rows={rows} columns={columns} cards={cards} testID="preview" />,
  );
}

test('draws every cell of the grid, with the cards at their coordinates', async () => {
  await renderPreview();

  const cells = screen.getAllByTestId(/^preview-cell-/, {
    includeHiddenElements: true,
  });
  expect(cells).toHaveLength(6);
  expect(
    screen.getByTestId('preview-cell-0-0', { includeHiddenElements: true }),
  ).toHaveTextContent('Sì');
  expect(
    screen.getByTestId('preview-cell-1-2', { includeHiddenElements: true }),
  ).toHaveTextContent('Ho bisogno di una pausa lunga');
  expect(
    screen.getByTestId('preview-cell-0-1', { includeHiddenElements: true }),
  ).toHaveTextContent('');
});

test('is decorative: hidden from assistive technology as a whole', async () => {
  await renderPreview();

  expect(screen.queryByText('Sì')).not.toBeOnTheScreen();
  expect(
    screen.getByText('Sì', { includeHiddenElements: true }),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('preview', { includeHiddenElements: true })).toHaveProp(
    'importantForAccessibility',
    'no-hide-descendants',
  );
  expect(screen.getByTestId('preview', { includeHiddenElements: true })).toHaveProp(
    'accessibilityElementsHidden',
    true,
  );
});

test('a thumbnail label keeps to its cell: at most two lines, ended by an ellipsis', async () => {
  await renderPreview();

  const label = screen.getByText('Ho bisogno di una pausa lunga', {
    includeHiddenElements: true,
  });
  expect(label).toHaveProp('numberOfLines', 2);
  expect(label).toHaveProp('ellipsizeMode', 'tail');
});

test('rows and columns share the preview evenly, one row of cells per grid row', async () => {
  await renderPreview(6, 4);

  const rows = screen.getAllByTestId(/^preview-row-/, {
    includeHiddenElements: true,
  });
  expect(rows).toHaveLength(6);
  for (const row of rows) {
    expect(StyleSheet.flatten(row.props.style).flex).toBe(1);
  }
  expect(
    screen.getAllByTestId(/^preview-cell-/, { includeHiddenElements: true }),
  ).toHaveLength(24);
});
