/**
 * The first-launch starter grid (D10, PO M2A).
 *
 * @format
 */

import { createStarterDocument, STARTER_GRID_NAME } from '../starter';
import { sequentialIds } from '../testing/fixtures';
import { validateDocument } from '../validation';

test('one editable 2 x 3 Italian grid, "Comunicazione quotidiana", with six cards', () => {
  const document = createStarterDocument(sequentialIds());

  expect(STARTER_GRID_NAME).toBe('Comunicazione quotidiana');
  expect(validateDocument(document)).toEqual({ ok: true, document });
  expect(document.images).toEqual([]);
  expect(document.grids).toHaveLength(1);
  const [grid] = document.grids;
  expect(grid).toMatchObject({
    name: 'Comunicazione quotidiana',
    rows: 2,
    columns: 3,
  });
  const byCell = Object.fromEntries(
    grid.cards.map(c => [`${c.row},${c.column}`, c.label]),
  );
  expect(byCell).toEqual({
    '0,0': 'Sì',
    '0,1': 'No',
    '0,2': 'Aiutami',
    '1,0': 'Ho sete',
    '1,1': 'Ho dolore',
    '1,2': 'Sono stanco',
  });
  expect(grid.cards.every(c => c.imageId === null)).toBe(true);
});

test('every starter grid and card gets a fresh identity', () => {
  const ids = sequentialIds();
  const first = createStarterDocument(ids);
  const second = createStarterDocument(ids);
  const all = [first, second].flatMap(d =>
    d.grids.flatMap(g => [g.id, ...g.cards.map(c => c.id)]),
  );
  expect(new Set(all).size).toBe(14);
});
