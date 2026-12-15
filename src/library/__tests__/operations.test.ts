/**
 * Pure library operations (M2A) and V-D2: grid creation, renaming and
 * deletion; adding, editing and deleting cards at fixed cells; stable
 * identities; no operation moves or drops a card silently (DI-4, DI-5); every
 * result validates (DI-7).
 *
 * @format
 */

import { defaultPreferences } from '../../preferences';
import { MAX_CARD_LABEL_LENGTH, MAX_GRID_NAME_LENGTH } from '../limits';
import {
  addCard,
  createGrid,
  deleteCard,
  deleteGrid,
  editCard,
  moveCard,
  renameGrid,
  type OperationResult,
} from '../operations';
import { idNumber, sampleDocument, sequentialIds } from '../testing/fixtures';
import type { LibraryDocument } from '../types';
import { serializeDocument, validateDocument } from '../validation';

const CASA = idNumber(1);
const VUOTA = idNumber(5);
const SI = idNumber(2);
const PAUSA = idNumber(3);
const NO = idNumber(4);
const NEW = idNumber(100);

function documentOf(result: OperationResult): LibraryDocument {
  if (!result.ok) {
    throw new Error(`operation failed: ${result.reason}`);
  }
  expect(validateDocument(result.document).ok).toBe(true);
  return result.document;
}

function cellsOf(document: LibraryDocument) {
  return new Map(
    document.grids.flatMap(g =>
      g.cards.map(c => [c.id, `${g.id}@${c.row},${c.column}`] as const),
    ),
  );
}

describe('grids', () => {
  test('a new grid is named, empty and added after the existing ones', () => {
    const before = sampleDocument();
    const after = documentOf(
      createGrid(before, { id: NEW, name: '  Scuola ', rows: 4, columns: 1 }),
    );

    expect(after.grids.map(g => g.id)).toEqual([CASA, VUOTA, NEW]);
    expect(after.grids[2]).toEqual({
      id: NEW,
      name: 'Scuola',
      rows: 4,
      columns: 1,
      cards: [],
    });
    // Pure: the input is unchanged.
    expect(before).toEqual(sampleDocument());
  });

  test.each([
    [1, 1],
    [1, 6],
    [6, 1],
    [6, 6],
    [2, 3],
  ])('rows and columns are independent: %i x %i', (rows, columns) => {
    const after = documentOf(
      createGrid(sampleDocument(), { id: NEW, name: 'G', rows, columns }),
    );
    expect(after.grids[2]).toMatchObject({ rows, columns });
  });

  test.each([
    [0, 3],
    [7, 3],
    [2, 0],
    [2, 7],
    [2.5, 3],
    [Number.NaN, 3],
  ])('%s x %s is not a valid grid', (rows, columns) => {
    expect(
      createGrid(sampleDocument(), { id: NEW, name: 'G', rows, columns }),
    ).toEqual({ ok: false, reason: 'invalidDimensions' });
  });

  test('names may repeat: a name is not an identity', () => {
    const after = documentOf(
      createGrid(sampleDocument(), { id: NEW, name: 'Casa', rows: 2, columns: 3 }),
    );
    expect(after.grids.filter(g => g.name === 'Casa')).toHaveLength(2);
  });

  test.each([
    ['', 'blank'],
    ['   ', 'blank'],
    ['n'.repeat(MAX_GRID_NAME_LENGTH + 1), 'tooLong'],
  ] as const)('the name %j is refused (%s), never truncated', (name, problem) => {
    expect(
      createGrid(sampleDocument(), { id: NEW, name, rows: 2, columns: 3 }),
    ).toEqual({ ok: false, reason: 'invalidName', problem });
    expect(renameGrid(sampleDocument(), { gridId: CASA, name })).toEqual({
      ok: false,
      reason: 'invalidName',
      problem,
    });
  });

  test('an identifier already used by any grid or card is refused', () => {
    for (const id of [CASA, SI]) {
      expect(
        createGrid(sampleDocument(), { id, name: 'G', rows: 1, columns: 1 }),
      ).toEqual({ ok: false, reason: 'duplicateId' });
    }
  });

  test('renaming changes the name only', () => {
    const before = sampleDocument();
    const after = documentOf(
      renameGrid(before, { gridId: CASA, name: ' Cucina ' }),
    );
    expect(after.grids[0]).toEqual({ ...before.grids[0], name: 'Cucina' });
    expect(after.grids[1]).toBe(before.grids[1]);
  });

  test('deleting a grid removes it with its cards and keeps the order of the others', () => {
    const three = documentOf(
      createGrid(sampleDocument(), { id: NEW, name: 'G', rows: 1, columns: 1 }),
    );
    const after = documentOf(deleteGrid(three, { gridId: VUOTA }));
    expect(after.grids.map(g => g.id)).toEqual([CASA, NEW]);
  });

  test('deleting the last grid leaves an empty, valid library', () => {
    const one = documentOf(deleteGrid(sampleDocument(), { gridId: CASA }));
    const none = documentOf(deleteGrid(one, { gridId: VUOTA }));
    expect(none).toEqual({
      schemaVersion: 3,
      settings: defaultPreferences(),
      grids: [],
      images: [],
    });
  });

  test('an unknown grid is reported, never created or ignored', () => {
    const missing = idNumber(77);
    expect(renameGrid(sampleDocument(), { gridId: missing, name: 'X' })).toEqual(
      { ok: false, reason: 'gridNotFound' },
    );
    expect(deleteGrid(sampleDocument(), { gridId: missing })).toEqual({
      ok: false,
      reason: 'gridNotFound',
    });
  });
});

describe('cards', () => {
  test('a card is added at its cell with a new identity; other cells stay empty', () => {
    const after = documentOf(
      addCard(sampleDocument(), {
        gridId: CASA,
        cardId: NEW,
        row: 1,
        column: 2,
        label: ' Ho sete ',
      }),
    );
    const casa = after.grids[0];
    expect(casa.cards).toHaveLength(4);
    expect(casa.cards.find(c => c.id === NEW)).toEqual({
      id: NEW,
      label: 'Ho sete',
      row: 1,
      column: 2,
      imageId: null,
    });
    // (0, 1) and (1, 0) remain empty cells: no placeholder entries.
    expect(
      casa.cards.map(c => `${c.row},${c.column}`).sort(),
    ).toEqual(['0,0', '0,2', '1,1', '1,2']);
  });

  test('an occupied cell or a cell outside the grid is refused', () => {
    const base = { gridId: CASA, cardId: NEW, label: 'X' };
    expect(addCard(sampleDocument(), { ...base, row: 0, column: 0 })).toEqual({
      ok: false,
      reason: 'cellOccupied',
    });
    for (const [row, column] of [
      [2, 0],
      [0, 3],
      [-1, 0],
      [0.5, 0],
    ]) {
      expect(addCard(sampleDocument(), { ...base, row, column })).toEqual({
        ok: false,
        reason: 'cellOutOfRange',
      });
    }
  });

  test.each([
    ['', 'blank'],
    ['l'.repeat(MAX_CARD_LABEL_LENGTH + 1), 'tooLong'],
  ] as const)('the label %j is refused (%s)', (label, problem) => {
    expect(
      addCard(sampleDocument(), {
        gridId: CASA,
        cardId: NEW,
        row: 1,
        column: 2,
        label,
      }),
    ).toEqual({ ok: false, reason: 'invalidLabel', problem });
    expect(
      editCard(sampleDocument(), { gridId: CASA, cardId: SI, label }),
    ).toEqual({ ok: false, reason: 'invalidLabel', problem });
  });

  test('a card identifier already in use is refused', () => {
    expect(
      addCard(sampleDocument(), {
        gridId: CASA,
        cardId: VUOTA,
        row: 1,
        column: 2,
        label: 'X',
      }),
    ).toEqual({ ok: false, reason: 'duplicateId' });
  });

  test('editing a label keeps the identity and the cell', () => {
    const after = documentOf(
      editCard(sampleDocument(), {
        gridId: CASA,
        cardId: PAUSA,
        label: 'Pausa',
      }),
    );
    expect(after.grids[0].cards.find(c => c.id === PAUSA)).toEqual({
      id: PAUSA,
      label: 'Pausa',
      row: 0,
      column: 2,
      imageId: null,
    });
  });

  test('deleting a card removes only that card; its cell becomes empty', () => {
    const after = documentOf(
      deleteCard(sampleDocument(), { gridId: CASA, cardId: SI }),
    );
    expect(after.grids[0].cards.map(c => c.id)).toEqual([PAUSA, NO]);
    expect(after.grids[1]).toEqual(sampleDocument().grids[1]);
  });

  test('a card is found only in its own grid', () => {
    expect(
      editCard(sampleDocument(), { gridId: VUOTA, cardId: SI, label: 'X' }),
    ).toEqual({ ok: false, reason: 'cardNotFound' });
    expect(deleteCard(sampleDocument(), { gridId: VUOTA, cardId: SI })).toEqual(
      { ok: false, reason: 'cardNotFound' },
    );
    expect(
      deleteCard(sampleDocument(), { gridId: idNumber(77), cardId: SI }),
    ).toEqual({ ok: false, reason: 'gridNotFound' });
  });
});

// V-D2: across any sequence of operations, a card that survives keeps its
// grid and cell, a card disappears only through deleteCard or deleteGrid,
// and every document validates.
test('no sequence of operations moves a card or drops one silently', () => {
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    // The high bits: the low bits of this generator repeat with short periods.
    return Math.floor(seed / 65536) % n;
  };
  const newId = sequentialIds(1000);
  let document = sampleDocument();
  const applied = [0, 0, 0, 0, 0, 0];

  for (let step = 0; step < 2000; step++) {
    const before = cellsOf(document);
    const grids = document.grids;
    const g = grids.length > 0 ? grids[random(grids.length)] : undefined;
    const c = g && g.cards.length > 0 ? g.cards[random(g.cards.length)] : undefined;
    let result: OperationResult;
    let removed: string[] = [];
    const kind = random(6);
    switch (kind) {
      case 0:
        result = createGrid(document, {
          id: newId(),
          name: `G${step}`,
          rows: 1 + random(6),
          columns: 1 + random(6),
        });
        break;
      case 1:
        result = g
          ? renameGrid(document, { gridId: g.id, name: `R${step}` })
          : { ok: false, reason: 'gridNotFound' };
        break;
      case 2:
        result =
          g && random(4) === 0
            ? deleteGrid(document, { gridId: g.id })
            : { ok: false, reason: 'gridNotFound' };
        removed = g ? g.cards.map(x => x.id) : [];
        break;
      case 3:
        result = g
          ? addCard(document, {
              gridId: g.id,
              cardId: newId(),
              row: random(g.rows),
              column: random(g.columns),
              label: `L${step}`,
            })
          : { ok: false, reason: 'gridNotFound' };
        break;
      case 4:
        result =
          g && c
            ? editCard(document, { gridId: g.id, cardId: c.id, label: `E${step}` })
            : { ok: false, reason: 'cardNotFound' };
        break;
      default:
        result =
          g && c
            ? deleteCard(document, { gridId: g.id, cardId: c.id })
            : { ok: false, reason: 'cardNotFound' };
        removed = c ? [c.id] : [];
    }
    if (!result.ok) {
      continue;
    }
    applied[kind] += 1;
    expect(validateDocument(result.document).ok).toBe(true);
    const after = cellsOf(result.document);
    for (const [id, cell] of before) {
      if (after.has(id)) {
        expect(after.get(id)).toBe(cell);
      } else {
        expect(removed).toContain(id);
      }
    }
    document = result.document;
  }
  // Every kind of operation really applied, many times.
  for (const count of applied) {
    expect(count).toBeGreaterThan(20);
  }
  expect(serializeDocument(document).length).toBeGreaterThan(200);
});

describe('explicit move within one grid (M3A)', () => {
  const before = sampleDocument();
  const [source, other, destination] = before.grids[0].cards;
  const insertion = {
    gridId: CASA,
    source,
    row: 1,
    column: 1,
    destination,
    between: [null, other, null],
  };

  test('an empty destination leaves a hole, even across rows', () => {
    const after = documentOf(
      moveCard(before, {
        ...insertion,
        column: 2,
        destination: null,
        between: [],
      }),
    );
    expect(after.grids[0].cards).toEqual([
      { ...source, row: 1, column: 2 },
      other,
      destination,
    ]);
    expect(before).toEqual(sampleDocument());
  });

  test('one insertion preserves both images, labels, identities and all other data', () => {
    const images = [8, 9].map(n => ({
      id: idNumber(n),
      mediaType: 'image/png' as const,
      width: 40,
      height: 60,
    }));
    const first = { ...source, imageId: images[0].id };
    const last = { ...destination, label: first.label, imageId: images[1].id };
    const [grid, untouched] = before.grids;
    const input = {
      ...before,
      images,
      grids: [{ ...grid, cards: [first, other, last] }, untouched],
    };
    const original = serializeDocument(input);
    expect(
      documentOf(
        moveCard(input, { ...insertion, source: first, destination: last }),
      ),
    ).toEqual({
      ...input,
      grids: [
        {
          ...grid,
          cards: [
            { ...first, row: 1, column: 1 },
            { ...other, row: 0, column: 1 },
            { ...last, row: 1, column: 0 },
          ],
        },
        untouched,
      ],
    });
    expect(serializeDocument(input)).toBe(original);
  });

  test('reverse insertion shifts holes and ignores storage order', () => {
    const [grid, untouched] = before.grids;
    const input = {
      ...before,
      grids: [{ ...grid, cards: [other, destination, source] }, untouched],
    };
    const after = documentOf(
      moveCard(input, {
        ...insertion,
        source: destination,
        row: 0,
        column: 0,
        destination: source,
      }),
    );
    expect(after.grids[0].cards).toEqual([
      { ...other, row: 1, column: 0 },
      { ...destination, row: 0, column: 0 },
      { ...source, row: 0, column: 1 },
    ]);
  });

  test.each([
    { between: [] },
    { between: [null, { ...other, label: 'Old' }, null] },
    { between: [null, null, null] },
    { row: -1 },
    { column: 3 },
    { row: 0.1 },
    { column: NaN },
    { row: 0, column: 0, destination: source },
    { gridId: VUOTA, row: 0, column: 0, destination: null },
    { gridId: NEW },
    { source: { ...source, id: NO } },
    { source: { ...source, row: 1 } },
    { source: { ...source, label: 'old' } },
    { destination: null },
    { destination: other },
    { destination: { ...destination, imageId: NEW } },
    { row: 0, column: 1 },
  ])('refuses invalid or stale input %j', change => {
    expect(moveCard(before, { ...insertion, ...change }).ok).toBe(false);
    expect(before).toEqual(sampleDocument());
  });
});
