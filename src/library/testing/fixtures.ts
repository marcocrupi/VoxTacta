/**
 * Synthetic library data for Jest. Never imported by app code.
 *
 * @format
 */

import { defaultPreferences } from '../../preferences';
import type { CardV1, GridV1, LibraryDocument } from '../types';

/**
 * Deterministic version 4 UUIDs: 00000000-0000-4000-8000-<n in hex>. Each
 * call of the returned function gives the next one.
 */
export function sequentialIds(start = 1): () => string {
  let next = start;
  return () => {
    const id = `00000000-0000-4000-8000-${next.toString(16).padStart(12, '0')}`;
    next += 1;
    return id;
  };
}

/** The n-th identifier of sequentialIds(). */
export function idNumber(n: number): string {
  return sequentialIds(n)();
}

export function card(
  n: number,
  row: number,
  column: number,
  label: string,
): CardV1 {
  return { id: idNumber(n), label, row, column, imageId: null };
}

export function grid(
  n: number,
  name: string,
  rows: number,
  columns: number,
  cards: CardV1[] = [],
): GridV1 {
  return { id: idNumber(n), name, rows, columns, cards };
}

/**
 * Two grids: a 2 x 3 grid with three cards and three empty cells, and an
 * empty 1 x 1 grid. Identifiers 1 to 5.
 */
export function sampleDocument(): LibraryDocument {
  return {
    schemaVersion: 2,
    settings: defaultPreferences(),
    grids: [
      grid(1, 'Casa', 2, 3, [
        card(2, 0, 0, 'Sì'),
        card(3, 0, 2, 'Ho bisogno di una pausa'),
        card(4, 1, 1, 'No'),
      ]),
      grid(5, 'Vuota', 1, 1),
    ],
    images: [],
  };
}
