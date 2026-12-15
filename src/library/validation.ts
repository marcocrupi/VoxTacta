/**
 * Validation, parsing and serialization of the library document
 * (docs/DATA_MODEL.md, DI-1 to DI-3, DI-6 to DI-9, P-2) and of the names and
 * labels that users type (D18).
 *
 * Validation is strict: an unknown or absent field makes the document
 * invalid, so that nothing this build does not understand is silently
 * dropped by the next commit. A newer schema version is never judged here:
 * it is unsupported, not corrupt.
 *
 * Pure TypeScript: no React, React Native or native imports.
 *
 * @format
 */

import {
  MAX_CARD_LABEL_LENGTH,
  MAX_DOCUMENT_BYTES,
  MAX_GRID_DIMENSION,
  MAX_GRID_NAME_LENGTH,
  MIN_GRID_DIMENSION,
} from './limits';
import {
  SCHEMA_VERSION,
  type LibraryDocumentV1,
  type LibraryDocumentV2,
  type CardV1,
  type GridV1,
  type ImageAssetV1,
  type LibraryDocument,
} from './types';
import {
  validVoiceIdentifier,
  languages,
  voices,
  type Preferences,
} from '../preferences';

/** Why a name or a label cannot be stored. */
export type TextProblem =
  /** Nothing visible: empty, white space or invisible characters only. */
  | 'blank'
  /** Longer than its limit (D18). It is refused, never truncated. */
  | 'tooLong'
  /** Not well-formed Unicode (a lone surrogate). */
  | 'malformed';

const IDENTIFIER =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** White space and invisible format characters, which alone show nothing. */
const INVISIBLE = /[\s\u200B-\u200D\u2060\uFEFF]/g;

/** A lower-case random (version 4) UUID. */
export function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && IDENTIFIER.test(value);
}

/**
 * The text as stored: without leading and trailing white space, which a
 * keyboard often adds and which is neither shown nor spoken. The rest of the
 * text is kept exactly.
 */
export function normalizeText(text: string): string {
  return text.trim();
}

function isWellFormed(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) {
        return false;
      }
      i += 1;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return false;
    }
  }
  return true;
}

/** Length in Unicode code points (a well-formed surrogate pair counts 1). */
function codePointLength(text: string): number {
  let length = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < text.length) {
      i += 1;
    }
    length += 1;
  }
  return length;
}

function checkText(text: string, maxLength: number): TextProblem | null {
  if (!isWellFormed(text)) {
    return 'malformed';
  }
  if (text.replace(INVISIBLE, '').length === 0) {
    return 'blank';
  }
  if (codePointLength(text) > maxLength) {
    return 'tooLong';
  }
  return null;
}

/** Why a grid name cannot be stored, or null. */
export function checkGridName(name: string): TextProblem | null {
  return checkText(name, MAX_GRID_NAME_LENGTH);
}

/** Why a card label cannot be stored, or null. */
export function checkCardLabel(label: string): TextProblem | null {
  return checkText(label, MAX_CARD_LABEL_LENGTH);
}

/** Bytes of the UTF-8 encoding of well-formed text. */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) {
      bytes += 1;
    } else if (unit < 0x800) {
      bytes += 2;
    } else if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < text.length) {
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

class Invalid extends Error {}

function fail(reason: string): never {
  throw new Invalid(reason);
}

function record(value: unknown, keys: readonly string[], what: string) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`${what} is not an object`);
  }
  const actual = Object.keys(value);
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      fail(`${what} has no ${key}`);
    }
  }
  for (const key of actual) {
    if (!keys.includes(key)) {
      fail(`${what} has an unknown field ${key}`);
    }
  }
  return value as Record<string, unknown>;
}

function list(value: unknown, what: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    fail(`${what} is not an array`);
  }
  return value;
}

function integer(value: unknown, min: number, max: number, what: string) {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    fail(`${what} is not an integer from ${min} to ${max}`);
  }
  return value;
}

function identifier(value: unknown, seen: Set<string>, what: string) {
  if (!isIdentifier(value)) {
    fail(`${what} is not an identifier`);
  }
  if (seen.has(value)) {
    fail(`${what} ${value} is not unique`);
  }
  seen.add(value);
  return value;
}

function checkedText(
  value: unknown,
  check: (candidate: string) => TextProblem | null,
  what: string,
) {
  if (typeof value !== 'string') {
    fail(`${what} is not a string`);
  }
  const problem = check(value);
  if (problem) {
    fail(`${what} is ${problem}`);
  }
  return value;
}

const DOCUMENT_KEYS = ['schemaVersion', 'grids', 'images'] as const;
const GRID_KEYS = ['id', 'name', 'rows', 'columns', 'cards'] as const;
const CARD_KEYS = ['id', 'label', 'row', 'column', 'imageId'] as const;
const IMAGE_KEYS = ['id', 'mediaType', 'width', 'height'] as const;

/** All versions share identical grid and image constraints. */
function readContents(raw: Record<string, unknown>) {
  const imageIds = new Set<string>();
  const images: ImageAssetV1[] = list(raw.images, 'images').map((item, i) => {
    const what = `image ${i}`;
    const image = record(item, IMAGE_KEYS, what);
    const id = identifier(image.id, imageIds, `${what} id`);
    if (image.mediaType !== 'image/jpeg' && image.mediaType !== 'image/png') {
      fail(`${what} has an unknown media type`);
    }
    return {
      id,
      mediaType: image.mediaType,
      width: integer(image.width, 1, Number.MAX_SAFE_INTEGER, `${what} width`),
      height: integer(
        image.height,
        1,
        Number.MAX_SAFE_INTEGER,
        `${what} height`,
      ),
    };
  });

  const gridIds = new Set<string>();
  const cardIds = new Set<string>();
  const referenced = new Set<string>();
  const grids: GridV1[] = list(raw.grids, 'grids').map((item, g) => {
    const what = `grid ${g}`;
    const grid = record(item, GRID_KEYS, what);
    const id = identifier(grid.id, gridIds, `${what} id`);
    const name = checkedText(grid.name, checkGridName, `${what} name`);
    const rows = integer(
      grid.rows,
      MIN_GRID_DIMENSION,
      MAX_GRID_DIMENSION,
      `${what} rows`,
    );
    const columns = integer(
      grid.columns,
      MIN_GRID_DIMENSION,
      MAX_GRID_DIMENSION,
      `${what} columns`,
    );
    const cells = new Set<string>();
    const cards: CardV1[] = list(grid.cards, `${what} cards`).map(
      (cardItem, c) => {
        const cardWhat = `${what} card ${c}`;
        const card = record(cardItem, CARD_KEYS, cardWhat);
        const cardId = identifier(card.id, cardIds, `${cardWhat} id`);
        const label = checkedText(
          card.label,
          checkCardLabel,
          `${cardWhat} label`,
        );
        const row = integer(card.row, 0, rows - 1, `${cardWhat} row`);
        const column = integer(
          card.column,
          0,
          columns - 1,
          `${cardWhat} column`,
        );
        const cell = `${row},${column}`;
        if (cells.has(cell)) {
          fail(`${what} has two cards at (${cell})`);
        }
        cells.add(cell);
        let imageId: string | null = null;
        if (card.imageId !== null) {
          if (!isIdentifier(card.imageId) || !imageIds.has(card.imageId)) {
            fail(`${cardWhat} references a missing image`);
          }
          imageId = card.imageId;
          referenced.add(imageId);
        }
        return { id: cardId, label, row, column, imageId };
      },
    );
    return { id, name, rows, columns, cards };
  });

  for (const image of images) {
    if (!referenced.has(image.id)) {
      fail(`image ${image.id} is not referenced by any card`);
    }
  }
  return { grids, images };
}

function checkSize(
  document: LibraryDocumentV1 | LibraryDocumentV2 | LibraryDocument,
) {
  if (utf8ByteLength(JSON.stringify(document)) > MAX_DOCUMENT_BYTES) {
    fail('the document is larger than the size limit');
  }
}

export type DocumentCheck =
  | { readonly ok: true; readonly document: LibraryDocument }
  | { readonly ok: false; readonly reason: string };

const V2_SETTINGS = ['language', 'voice', 'keyboardAudioEnabled'];

function readCommonSettings(raw: Record<string, unknown>) {
  const language = languages.find(item => item === raw.language);
  const { keyboardAudioEnabled } = raw;
  if (!language || typeof keyboardAudioEnabled !== 'boolean')
    fail('invalid settings');
  return { language, keyboardAudioEnabled };
}

function readSettings(value: unknown): Preferences {
  const raw = record(value, [...V2_SETTINGS, 'lowerPitch'], 'settings');
  const { lowerPitch, voice } = raw;
  if (typeof lowerPitch !== 'boolean') fail('invalid pitch');
  const common = readCommonSettings(raw);
  const preset = voices.find(item => item === voice);
  if (preset) return { ...common, voice: preset, lowerPitch };
  if (
    typeof voice !== 'string' ||
    !voice.startsWith('id:') ||
    !validVoiceIdentifier(voice.slice(3))
  ) {
    fail('invalid voice');
  }
  return { ...common, voice: `id:${voice.slice(3)}`, lowerPitch };
}

export function migrateV1(document: LibraryDocumentV1): LibraryDocumentV2 {
  return {
    ...document,
    schemaVersion: 2,
    settings: {
      language: 'it',
      voice: 'automatic',
      keyboardAudioEnabled: true,
    },
  };
}

export function migrateV2(document: LibraryDocumentV2): LibraryDocument {
  return {
    ...document,
    schemaVersion: SCHEMA_VERSION,
    settings: { ...document.settings, lowerPitch: false },
  };
}

export function validateDocument(value: unknown): DocumentCheck {
  try {
    const raw = record(value, [...DOCUMENT_KEYS, 'settings'], 'the document');
    if (raw.schemaVersion !== SCHEMA_VERSION) fail('invalid schema version');
    const settings = readSettings(raw.settings);
    const { grids, images } = readContents(raw);
    const document: LibraryDocument = {
      schemaVersion: SCHEMA_VERSION,
      grids,
      images,
      settings,
    };
    checkSize(document);
    return { ok: true, document };
  } catch (error) {
    if (error instanceof Invalid) {
      return { ok: false, reason: error.message };
    }
    throw error;
  }
}

export type ParsedDocument =
  | { readonly state: 'UNREADABLE'; readonly detail: string }
  | { readonly state: 'VALID'; readonly document: LibraryDocument }
  | { readonly state: 'CORRUPT'; readonly reason: string }
  | { readonly state: 'UNSUPPORTED_VERSION'; readonly version: number };

// Match VoxStorageEngine.readLimit. A bounded read may still be too
// large for v1. Limit the structural work of JSON.parse on untrusted input
// too, so e.g. millions of nested empty arrays cannot exhaust the heap.
// Also reject ambiguous top-level version keys before JSON.parse can
// discard a duplicate. Decode keys with JSON.parse, including escapes.
const READ_LIMIT = 64 * 1024 * 1024;

function scanDocument(text: string): { versionStart: number } | null {
  let quoted = false;
  let start = 0;
  let versionStart = -1;
  let depth = 0;
  let tokens = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        quoted = false;
        // A JSON escape takes at most six code units per ASCII character.
        if (depth === 1 && i - start <= 1 + 6 * 'schemaVersion'.length) {
          let next = i + 1;
          while (next < text.length && /[ \t\n\r]/.test(text[next])) {
            next++;
          }
          if (text[next] === ':') {
            try {
              if (JSON.parse(text.slice(start, i + 1)) === 'schemaVersion') {
                if (versionStart !== -1) {
                  return null;
                }
                versionStart = next + 1;
                while (/[ \t\n\r]/.test(text[versionStart])) {
                  versionStart++;
                }
              }
            } catch {
              return null;
            }
          }
        }
      }
    } else if (ch === '"') {
      quoted = true;
      start = i;
    } else if (ch === '[' || ch === '{') {
      depth++;
      tokens++;
    } else if (ch === ']' || ch === '}') {
      depth--;
    } else if (ch === ',') {
      tokens++;
    }
    if (depth > 128 || tokens > 2000000) {
      return null;
    }
  }
  return { versionStart };
}

/** Classify the version independently of the v1 document limit (P-2). */
export function parseDocumentText(text: string): ParsedDocument {
  const unknown = { state: 'UNREADABLE', detail: 'unknown version' } as const;
  if (text.length > READ_LIMIT) {
    return unknown;
  }
  const bytes = utf8ByteLength(text);
  const scan = bytes <= READ_LIMIT ? scanDocument(text) : null;
  if (!scan) {
    return unknown;
  }
  const oversized = bytes > MAX_DOCUMENT_BYTES;
  const bom = text.charCodeAt(0) === 0xfeff;
  let value: unknown;
  try {
    value = JSON.parse(bom ? text.slice(1) : text);
  } catch {
    return oversized ? unknown : { state: 'CORRUPT', reason: 'not JSON' };
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return oversized ? unknown : { state: 'CORRUPT', reason: 'not an object' };
  }
  const version = (value as Record<string, unknown>).schemaVersion;
  if (typeof version === 'number') {
    // JSON.parse can round to 1 or overflow. A recognized newer integer
    // always blocks writes. Only the exact token can authorize a known version.
    if (!Number.isSafeInteger(version)) {
      return unknown;
    }
    if (version > SCHEMA_VERSION) {
      return { state: 'UNSUPPORTED_VERSION', version };
    }
    const token = String(version);
    if (
      !text.startsWith(token, scan.versionStart) ||
      !/[,} \t\n\r]/.test(text[scan.versionStart + token.length])
    ) {
      return unknown;
    }
  }
  if (version !== 1 && version !== 2 && version !== SCHEMA_VERSION) {
    return oversized
      ? unknown
      : { state: 'CORRUPT', reason: 'no known schema version' };
  }
  if (oversized || bom) {
    return {
      state: 'CORRUPT',
      reason: oversized ? 'larger than the size limit' : 'byte order mark',
    };
  }
  if (version === 1 || version === 2) {
    try {
      // Check the stored shape before migrating. A full-size older library
      // remains readable even when its next write would exceed the limit.
      if (version === 1) {
        const legacy: LibraryDocumentV1 = {
          schemaVersion: 1,
          ...readContents(record(value, DOCUMENT_KEYS, 'the document')),
        };
        checkSize(legacy);
        return { state: 'VALID', document: migrateV2(migrateV1(legacy)) };
      }
      const raw = record(value, [...DOCUMENT_KEYS, 'settings'], 'the document');
      const settings = record(raw.settings, V2_SETTINGS, 'settings');
      const voice = voices.find(item => item === settings.voice);
      if (!voice) fail('invalid v2 voice');
      const legacy: LibraryDocumentV2 = {
        schemaVersion: 2,
        ...readContents(raw),
        settings: { ...readCommonSettings(settings), voice },
      };
      checkSize(legacy);
      return { state: 'VALID', document: migrateV2(legacy) };
    } catch (error) {
      if (error instanceof Invalid)
        return { state: 'CORRUPT', reason: error.message };
      throw error;
    }
  }
  const check = validateDocument(value);
  return check.ok
    ? { state: 'VALID', document: check.document }
    : { state: 'CORRUPT', reason: check.reason };
}

/**
 * The stored text of a document: compact JSON with the fields in the schema
 * order, so that equal documents always give equal text.
 */
export function serializeDocument(document: LibraryDocument): string {
  return JSON.stringify({
    schemaVersion: document.schemaVersion,
    settings: {
      language: document.settings.language,
      voice: document.settings.voice,
      lowerPitch: document.settings.lowerPitch,
      keyboardAudioEnabled: document.settings.keyboardAudioEnabled,
    },
    grids: document.grids.map(grid => ({
      id: grid.id,
      name: grid.name,
      rows: grid.rows,
      columns: grid.columns,
      cards: grid.cards.map(card => ({
        id: card.id,
        label: card.label,
        row: card.row,
        column: card.column,
        imageId: card.imageId,
      })),
    })),
    images: document.images.map(image => ({
      id: image.id,
      mediaType: image.mediaType,
      width: image.width,
      height: image.height,
    })),
  });
}
