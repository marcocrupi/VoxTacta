/**
 * V-D1: validation of the library document (DI-1 to DI-3, DI-6, DI-8, DI-9,
 * P-2) and of names and labels (D18).
 *
 * @format
 */

import { defaultPreferences } from '../../preferences';
import {
  MAX_CARD_LABEL_LENGTH,
  MAX_DOCUMENT_BYTES,
  MAX_GRID_NAME_LENGTH,
} from '../limits';
import { card, grid, idNumber, sampleDocument } from '../testing/fixtures';
import type { LibraryDocument } from '../types';
import {
  checkCardLabel,
  checkGridName,
  isIdentifier,
  migrateV1,
  migrateV2,
  normalizeText,
  parseDocumentText,
  serializeDocument,
  utf8ByteLength,
  validateDocument,
} from '../validation';

/** A deep copy that a test can break. */
function mutable(): any {
  return JSON.parse(JSON.stringify(sampleDocument()));
}

function expectInvalid(value: unknown) {
  const result = validateDocument(value);
  expect(result.ok).toBe(false);
}

test('V-R8: migration is pure, repeatable and produces a valid current document', () => {
  const { grids, images } = sampleDocument();
  const legacy = Object.freeze({ schemaVersion: 1 as const, grids, images });
  const original = JSON.stringify(legacy);
  const v2 = Object.freeze(migrateV1(legacy));
  const migrated = migrateV2(v2);
  expect(JSON.stringify(legacy)).toBe(original);
  expect(migrateV1(legacy)).toEqual(v2);
  expect(migrateV2(v2)).toEqual(migrated);
  expect(parseDocumentText(JSON.stringify(v2))).toEqual({
    state: 'VALID',
    document: migrated,
  });
  expect(validateDocument(migrated)).toEqual({ ok: true, document: migrated });
  expect(parseDocumentText(original)).toEqual({
    state: 'VALID',
    document: migrated,
  });
  expect(parseDocumentText(serializeDocument(migrated))).toEqual({
    state: 'VALID',
    document: migrated,
  });
});

describe('valid documents', () => {
  test.each([
    [
      'an empty library',
      {
        schemaVersion: 3,
        settings: defaultPreferences(),
        grids: [],
        images: [],
      },
    ],
    ['grids with cards and empty cells', sampleDocument()],
    [
      'a 1 x 1 and a 6 x 6 grid, with cards in the far corners',
      {
        schemaVersion: 3,
        settings: defaultPreferences(),
        grids: [
          grid(1, 'Uno', 1, 1, [card(2, 0, 0, 'A')]),
          grid(3, 'Grande', 6, 6, [card(4, 0, 0, 'B'), card(5, 5, 5, 'C')]),
        ],
        images: [],
      },
    ],
    [
      'names and labels at their limits, with repeated names and labels',
      {
        schemaVersion: 3,
        settings: defaultPreferences(),
        grids: [
          grid(1, 'n'.repeat(MAX_GRID_NAME_LENGTH), 1, 2, [
            card(2, 0, 0, 'l'.repeat(MAX_CARD_LABEL_LENGTH)),
            card(3, 0, 1, 'l'.repeat(MAX_CARD_LABEL_LENGTH)),
          ]),
          grid(4, 'n'.repeat(MAX_GRID_NAME_LENGTH), 1, 1),
        ],
        images: [],
      },
    ],
    [
      'a card that references an image of the document',
      {
        schemaVersion: 3,
        settings: defaultPreferences(),
        grids: [
          grid(1, 'Foto', 1, 1, [
            { id: idNumber(2), label: 'Mela', row: 0, column: 0, imageId: idNumber(3) },
          ]),
        ],
        images: [
          { id: idNumber(3), mediaType: 'image/png', width: 10, height: 20 },
        ],
      },
    ],
  ])('accepts %s', (_name, document) => {
    const result = validateDocument(document);
    expect(result).toEqual({ ok: true, document });
  });

  test('a label of 500 emoji counts code points, not UTF-16 units', () => {
    const document = mutable();
    document.grids[0].cards[0].label = '😀'.repeat(MAX_CARD_LABEL_LENGTH);
    expect(validateDocument(document).ok).toBe(true);
    document.grids[0].cards[0].label = '😀'.repeat(MAX_CARD_LABEL_LENGTH + 1);
    expect(validateDocument(document).ok).toBe(false);
  });

  test('the validated document is a copy that carries no other property', () => {
    const document = sampleDocument();
    const result = validateDocument(document);
    if (!result.ok) {
      throw new Error(result.reason);
    }
    expect(result.document).not.toBe(document);
    expect(Object.keys(result.document)).toEqual([
      'schemaVersion',
      'grids',
      'images',
      'settings',
    ]);
    expect(Object.keys(result.document.grids[0])).toEqual([
      'id',
      'name',
      'rows',
      'columns',
      'cards',
    ]);
    expect(Object.keys(result.document.grids[0].cards[0])).toEqual([
      'id',
      'label',
      'row',
      'column',
      'imageId',
    ]);
  });
});

describe('rejected documents', () => {
  test.each([
    ['null', null],
    ['an array', []],
    ['a string', 'library'],
  ])('%s is not a document', (_name, value) => {
    expectInvalid(value);
  });

  // Each case breaks one rule of an otherwise valid document.
  test.each<[string, (document: any) => void]>([
    // Structure and DI-8: an absent field is never read as null or a default.
    ['schemaVersion is absent', d => delete d.schemaVersion],
    ['schemaVersion is a string', d => (d.schemaVersion = '1')],
    ['schemaVersion is 0', d => (d.schemaVersion = 0)],
    ['grids is absent', d => delete d.grids],
    ['grids is not an array', d => (d.grids = {})],
    ['images is absent', d => delete d.images],
    ['the document has an unknown field', d => (d.other = {})],
    ['missing pitch', d => delete d.settings.lowerPitch],
    ['invalid pitch', d => (d.settings.lowerPitch = null)],
    ['missing settings', d => delete d.settings],
    ['incomplete settings', d => (d.settings = {})],
    [
      'unknown language',
      d => (d.settings = { ...defaultPreferences(), language: 'ja' }),
    ],
    [
      'unavailable preference',
      d => (d.settings = { ...defaultPreferences(), voice: 'personal' }),
    ],
    [
      'null audio flag',
      d =>
        (d.settings = { ...defaultPreferences(), keyboardAudioEnabled: null }),
    ],
    [
      'unknown setting',
      d => (d.settings = { ...defaultPreferences(), other: true }),
    ],
    ['a grid has an unknown field', d => (d.grids[0].color = 'red')],
    ['a card has an unknown field', d => (d.grids[0].cards[0].kind = 'word')],
    ['a card has no imageId', d => delete d.grids[0].cards[0].imageId],
    ['a card has an undefined imageId', d => (d.grids[0].cards[0].imageId = undefined)],
    ['a grid is null', d => (d.grids[0] = null)],
    ['a card is a string', d => (d.grids[0].cards[0] = 'Sì')],
    // DI-1: identifiers.
    ['two grids share an id', d => (d.grids[1].id = d.grids[0].id)],
    [
      'two cards of a grid share an id',
      d => (d.grids[0].cards[1].id = d.grids[0].cards[0].id),
    ],
    [
      'two cards of different grids share an id',
      d => d.grids[1].cards.push({ ...d.grids[0].cards[0], row: 0, column: 0 }),
    ],
    ['a grid id is not a UUID', d => (d.grids[0].id = 'grid-1')],
    ['a grid id is upper case', d => (d.grids[0].id = '5F0C7F0E-9C1B-4A7E-B2B4-1F0E9F4C2D3A')],
    ['a card id is not version 4', d => (d.grids[0].cards[0].id = '00000000-0000-1000-8000-000000000002')],
    ['a card id is empty', d => (d.grids[0].cards[0].id = '')],
    // DI-2: dimensions.
    ['rows is 0', d => (d.grids[0].rows = 0)],
    ['rows is 7', d => (d.grids[0].rows = 7)],
    ['columns is 7', d => (d.grids[0].columns = 7)],
    ['columns is 2.5', d => (d.grids[0].columns = 2.5)],
    ['rows is a string', d => (d.grids[0].rows = '2')],
    // DI-3: cells.
    ['a card row is negative', d => (d.grids[0].cards[0].row = -1)],
    ['a card row equals rows', d => (d.grids[0].cards[0].row = 2)],
    ['a card column equals columns', d => (d.grids[0].cards[0].column = 3)],
    ['a card column is 0.5', d => (d.grids[0].cards[0].column = 0.5)],
    [
      'two cards share a cell',
      d => {
        d.grids[0].cards[1].row = 0;
        d.grids[0].cards[1].column = 0;
      },
    ],
    // DI-6: images.
    ['a card references a missing image', d => (d.grids[0].cards[0].imageId = idNumber(99))],
    [
      'an image is not referenced by any card',
      d => d.images.push({ id: idNumber(99), mediaType: 'image/png', width: 1, height: 1 }),
    ],
    [
      'an image has an unknown media type',
      d => {
        d.grids[0].cards[0].imageId = idNumber(99);
        d.images.push({ id: idNumber(99), mediaType: 'image/heic', width: 1, height: 1 });
      },
    ],
    [
      'an image has a zero width',
      d => {
        d.grids[0].cards[0].imageId = idNumber(99);
        d.images.push({ id: idNumber(99), mediaType: 'image/png', width: 0, height: 1 });
      },
    ],
    // D18 and DI-9: names and labels.
    ['a name is empty', d => (d.grids[0].name = '')],
    ['a name is only spaces', d => (d.grids[0].name = '   ')],
    ['a name is too long', d => (d.grids[0].name = 'n'.repeat(MAX_GRID_NAME_LENGTH + 1))],
    ['a label is blank', d => (d.grids[0].cards[0].label = ' \n\t')],
    ['a label is an invisible space', d => (d.grids[0].cards[0].label = '​')],
    ['a label is too long', d => (d.grids[0].cards[0].label = 'l'.repeat(MAX_CARD_LABEL_LENGTH + 1))],
    ['a label has a lone surrogate', d => (d.grids[0].cards[0].label = 'A\uD800')],
    ['a label is a number', d => (d.grids[0].cards[0].label = 1)],
  ])('%s', (_name, breakIt) => {
    const document = mutable();
    expect(validateDocument(document).ok).toBe(true);
    breakIt(document);
    expectInvalid(document);
  });

  test('a document larger than the size limit is rejected', () => {
    // Long two-byte labels make the document grow fast.
    const label = 'è'.repeat(MAX_CARD_LABEL_LENGTH);
    let n = 1;
    const grids = [];
    let bytes = 0;
    while (bytes <= MAX_DOCUMENT_BYTES) {
      const cards = [];
      const gridId = n++;
      for (let row = 0; row < 6; row++) {
        for (let column = 0; column < 6; column++) {
          cards.push(card(n++, row, column, label));
        }
      }
      grids.push(grid(gridId, 'Griglia', 6, 6, cards));
      bytes += 36 * 2 * MAX_CARD_LABEL_LENGTH;
    }
    const document: LibraryDocument = {
      schemaVersion: 3,
      settings: defaultPreferences(),
      grids,
      images: [],
    };
    expect(utf8ByteLength(serializeDocument(document))).toBeGreaterThan(
      MAX_DOCUMENT_BYTES,
    );

    expectInvalid(document);
    expect(parseDocumentText(serializeDocument(document)).state).toBe(
      'CORRUPT',
    );
  });
});

describe('parsing a stored file', () => {
  test('a valid file gives its document', () => {
    const text = serializeDocument(sampleDocument());
    expect(parseDocumentText(text)).toEqual({
      state: 'VALID',
      document: sampleDocument(),
    });
  });

  test.each([
    ['empty', ''],
    ['not JSON', '{"schemaVersion":1,'],
    ['JSON but not an object', '[1]'],
    ['without a version', '{"grids":[],"images":[]}'],
    ['with a negative version', '{"schemaVersion":-1,"grids":[],"images":[]}'],
    ['with a byte order mark', '﻿{"schemaVersion":1,"grids":[],"images":[]}'],
    ['v1 with invalid content', '{"schemaVersion":1,"grids":[{}],"images":[]}'],
  ])('a file %s is corrupt', (_name, text) => {
    expect(parseDocumentText(text).state).toBe('CORRUPT');
  });

  test.each([
    ['a known shape', '{"schemaVersion":4,"grids":[],"images":[]}', 4],
    ['content this build cannot judge', '{"schemaVersion":7,"whatever":true}', 7],
  ])('a newer version with %s is unsupported, never corrupt', (_n, text, v) => {
    expect(parseDocumentText(text)).toEqual({
      state: 'UNSUPPORTED_VERSION',
      version: v,
    });
  });

  test('serialization round-trips and does not depend on key order', () => {
    const document = sampleDocument();
    const reordered = {
      images: [],
      grids: document.grids.map(g => ({
        cards: g.cards.map(c => ({
          imageId: c.imageId,
          column: c.column,
          row: c.row,
          label: c.label,
          id: c.id,
        })),
        columns: g.columns,
        rows: g.rows,
        name: g.name,
        id: g.id,
      })),
      schemaVersion: 3 as const,
      settings: defaultPreferences(),
    };
    expect(serializeDocument(reordered)).toBe(serializeDocument(document));
    const parsed = parseDocumentText(serializeDocument(document));
    expect(parsed).toEqual({ state: 'VALID', document });
  });
});

describe('names and labels', () => {
  test.each([
    ['', 'blank'],
    ['   ', 'blank'],
    ['\n\t', 'blank'],
    ['\u00A0\u200B\uFEFF', 'blank'],
    ['\u200C\u200D\u2060', 'blank'],
    ['\u200BSì\u2060', null],
    ['Sì', null],
    [' Sì ', null],
    ['A\uDC00', 'malformed'],
  ] as const)('label %j: %s', (label, problem) => {
    expect(checkCardLabel(label)).toBe(problem);
  });

  test('labels and names are limited in code points, without truncation', () => {
    expect(checkCardLabel('a'.repeat(MAX_CARD_LABEL_LENGTH))).toBeNull();
    expect(checkCardLabel('a'.repeat(MAX_CARD_LABEL_LENGTH + 1))).toBe(
      'tooLong',
    );
    expect(checkGridName('😀'.repeat(MAX_GRID_NAME_LENGTH))).toBeNull();
    expect(checkGridName('😀'.repeat(MAX_GRID_NAME_LENGTH + 1))).toBe(
      'tooLong',
    );
    expect(checkGridName('  ')).toBe('blank');
  });

  test('normalizing removes only leading and trailing white space', () => {
    expect(normalizeText('  Ho  sete \n')).toBe('Ho  sete');
    expect(normalizeText('Sì')).toBe('Sì');
  });

  test('identifiers are lower-case version 4 UUIDs', () => {
    expect(isIdentifier(idNumber(1))).toBe(true);
    expect(isIdentifier('5f0c7f0e-9c1b-4a7e-b2b4-1f0e9f4c2d3a')).toBe(true);
    expect(isIdentifier('5F0C7F0E-9C1B-4A7E-B2B4-1F0E9F4C2D3A')).toBe(false);
    expect(isIdentifier('5f0c7f0e-9c1b-1a7e-b2b4-1f0e9f4c2d3a')).toBe(false);
    expect(isIdentifier('5f0c7f0e-9c1b-4a7e-c2b4-1f0e9f4c2d3a')).toBe(false);
    expect(isIdentifier('../library.json')).toBe(false);
    expect(isIdentifier(42)).toBe(false);
  });

  test('UTF-8 length', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('è')).toBe(2);
    expect(utf8ByteLength('€')).toBe(3);
    expect(utf8ByteLength('😀')).toBe(4);
  });
});

test('W-V1: read the actual top-level version before applying the v1 byte limit', () => {
  const pad = 'x'.repeat(MAX_DOCUMENT_BYTES);
  expect(parseDocumentText(JSON.stringify({ schemaVersion: 4, pad }))).toEqual({
    state: 'UNSUPPORTED_VERSION',
    version: 4,
  });
  expect(
    parseDocumentText(
      `{"nested":{"schemaVersion":1},"pad":"${pad}","schema\\u0056ersion":4}`,
    ),
  ).toEqual({ state: 'UNSUPPORTED_VERSION', version: 4 });
  expect(parseDocumentText(`{"pad":"${pad}","schemaVersion":`).state).toBe(
    'UNREADABLE',
  );
});

test('ambiguous or excessively nested versions cannot authorize replacement', () => {
  expect(
    parseDocumentText(
      '{"schemaVersion":2,"schema\\u0056ersion":1,"grids":[],"images":[]}',
    ).state,
  ).toBe('UNREADABLE');
  expect(
    parseDocumentText(
      '{"schemaVersion":2,"data":' + '['.repeat(150) + ']'.repeat(150) + '}',
    ).state,
  ).toBe('UNREADABLE');
  expect(
    parseDocumentText(
      '{"schemaVersion":2,"pad":"' + 'x'.repeat(64 * 1024 * 1024) + '"}',
    ).state,
  ).toBe('UNREADABLE');
});

test.each([
  '3e0',
  '3.0',
  '2.0',
  '2e0',
  '2.00000000000000000001',
  '1.5',
  '1.0',
  '1e0',
  '10e-1',
  '1e999',
  '1e-999',
  '9007199254740993',
  '0.99999999999999999',
  '1.0000000000000000001',
  '9'.repeat(310),
])(
  'an ambiguous or noncanonical numeric version %s cannot authorize migration or writing',
  token => {
    const text =
      '{"grids":[],"images":[],"schema\\u0056ersion" : \n' + token + ' }';
    expect(parseDocumentText(text).state).toBe('UNREADABLE');
  },
);

test('the canonical token accepts JSON spacing and escaped keys, and newer versions stay protected', () => {
  expect(
    parseDocumentText('{"grids":[],"images":[],"schema\\u0056ersion" : \n1 }')
      .state,
  ).toBe('VALID');
  expect(parseDocumentText('{"schemaVersion":4e0}').state).toBe(
    'UNSUPPORTED_VERSION',
  );
});

test('v3 accepts explicit identifiers only in the new schema and rejects malformed ones', () => {
  const file = (version: number, voice: unknown) =>
    JSON.stringify({
      ...sampleDocument(),
      schemaVersion: version,
      settings: {
        language: 'it',
        keyboardAudioEnabled: true,
        voice,
        ...(version === 3 ? { lowerPitch: false } : {}),
      },
    });
  expect(parseDocumentText(file(3, 'id:local.it.1')).state).toBe('VALID');
  expect(parseDocumentText(file(2, 'id:local.it.1')).state).toBe('CORRUPT');
  for (const bad of [
    null,
    1,
    {},
    'male2',
    'id:',
    'id: ',
    'id:\n',
    'id:bad\0value',
    'id:\ud800',
  ]) {
    expect(parseDocumentText(file(3, bad)).state).toBe('CORRUPT');
  }
});
