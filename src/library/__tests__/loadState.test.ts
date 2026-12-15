/**
 * V-R1 (pure part): the file states, the image store states and the library
 * state with its commit permission, as in docs/DATA_MODEL.md#reading. The
 * store's own load is tested in libraryStore.test.ts.
 *
 * @format
 */

import {
  classifyDocument,
  classifyStore,
  commitPermission,
  libraryState,
  type FileState,
  type LibraryState,
} from '../loadState';
import { idNumber, sampleDocument } from '../testing/fixtures';
import { serializeDocument } from '../validation';

describe('file states', () => {
  test('missing, unreadable and not text are distinct states', () => {
    expect(classifyDocument({ kind: 'missing' }).state).toBe('MISSING');
    expect(
      classifyDocument({ kind: 'unreadable', detail: 'EACCES' }).state,
    ).toBe('UNREADABLE');
    expect(classifyDocument({ kind: 'notText' }).state).toBe('CORRUPT');
  });

  test('text that is not JSON, and JSON that fails validation, are corrupt', () => {
    expect(classifyDocument({ kind: 'text', text: 'nope' }).state).toBe(
      'CORRUPT',
    );
    expect(
      classifyDocument({
        kind: 'text',
        text: '{"schemaVersion":1,"grids":[{"id":1}],"images":[]}',
      }).state,
    ).toBe('CORRUPT');
  });

  test('a newer version is unsupported', () => {
    expect(
      classifyDocument({ kind: 'text', text: '{"schemaVersion":3}' }),
    ).toEqual({ state: 'UNSUPPORTED_VERSION', version: 3 });
  });

  test('a valid file keeps its document and its exact text', () => {
    const text = serializeDocument(sampleDocument());
    expect(classifyDocument({ kind: 'text', text })).toEqual({
      state: 'VALID',
      document: sampleDocument(),
      text,
    });
  });
});

describe('image store states', () => {
  test('a listing that failed is UNKNOWN, never EMPTY', () => {
    expect(classifyStore({ kind: 'failed', detail: 'EIO' })).toBe('UNKNOWN');
  });

  test('nothing, or only leftover temporary files, is EMPTY', () => {
    expect(classifyStore({ kind: 'listed', documents: [], images: [] })).toBe(
      'EMPTY',
    );
    expect(
      classifyStore({
        kind: 'listed',
        documents: ['images', '.tmp-1a2b'],
        images: [`.tmp-${idNumber(3)}`],
      }),
    ).toBe('EMPTY');
  });

  test.each([
    ['an image asset', [], [`${idNumber(3)}.jpg`]],
    ['a PNG asset', [], [`${idNumber(3)}.png`]],
    ['a file with another name among the images', [], ['photo.jpg']],
    ['a preserved damaged document', [`library.damaged-${idNumber(4)}.json`], []],
    ['a document the read did not see', ['library.json'], []],
    ['an unknown file', ['notes.txt'], []],
  ])('%s means stored data may exist: ASSETS', (_name, documents, images) => {
    expect(classifyStore({ kind: 'listed', documents, images })).toBe('ASSETS');
  });
});

const STATES: FileState[] = [
  'MISSING',
  'UNREADABLE',
  'CORRUPT',
  'UNSUPPORTED_VERSION',
  'VALID',
];
const R = 'RECOVERY_REQUIRED';
const U = 'UNSUPPORTED';
// Rows: current file; columns: recovery file, both in the order of STATES.
// MISSING/MISSING depends on the image store and is tested below.
const MATRIX: (LibraryState | null)[][] = [
  [null, R, R, U, R],
  [R, R, R, U, R],
  [R, R, R, U, R],
  [U, U, U, U, U],
  ['READY', R, 'READY', U, 'READY'],
];

describe('library states (docs/DATA_MODEL.md#library-states)', () => {
  STATES.forEach((current, i) =>
    STATES.forEach((recovery, j) => {
      const expected = MATRIX[i][j];
      if (expected === null) {
        return;
      }
      test(`current ${current}, recovery ${recovery}: ${expected}`, () => {
        for (const store of ['EMPTY', 'ASSETS', 'UNKNOWN', undefined] as const) {
          expect(libraryState(current, recovery, store)).toBe(expected);
        }
      });
    }),
  );

  test('both documents missing: a first launch only with an EMPTY store', () => {
    expect(libraryState('MISSING', 'MISSING', 'EMPTY')).toBe('MISSING');
    expect(libraryState('MISSING', 'MISSING', 'ASSETS')).toBe(R);
    expect(libraryState('MISSING', 'MISSING', 'UNKNOWN')).toBe(R);
    // Without a listing nothing is known about the store.
    expect(libraryState('MISSING', 'MISSING')).toBe(R);
  });

  test('commits: all when READY, the starter grid only when MISSING, none otherwise', () => {
    expect(commitPermission('READY')).toBe('all');
    expect(commitPermission('MISSING')).toBe('starterOnly');
    expect(commitPermission('RECOVERY_REQUIRED')).toBe('none');
    expect(commitPermission('UNSUPPORTED')).toBe('none');
  });
});
