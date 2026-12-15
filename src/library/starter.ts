/**
 * The starter grid written at the first launch (D10, PO M2A): one editable
 * 2 x 3 Italian grid. Its name and labels are user content, not interface
 * strings: once written they belong to the user and are never translated.
 *
 * Pure TypeScript: no React, React Native or native imports.
 *
 * @format
 */

import type { LibraryDocument } from './types';

export const STARTER_GRID_NAME = 'Comunicazione quotidiana';

/** The labels by row, left to right (PO M2A). */
const STARTER_ROWS = [
  ['Sì', 'No', 'Aiutami'],
  ['Ho sete', 'Ho dolore', 'Sono stanco'],
] as const;

/** A new starter document; newId gives a fresh identifier per call. */
export function createStarterDocument(newId: () => string): LibraryDocument {
  return {
    schemaVersion: 1,
    grids: [
      {
        id: newId(),
        name: STARTER_GRID_NAME,
        rows: STARTER_ROWS.length,
        columns: STARTER_ROWS[0].length,
        cards: STARTER_ROWS.flatMap((labels, row) =>
          labels.map((label, column) => ({
            id: newId(),
            label,
            row,
            column,
            imageId: null,
          })),
        ),
      },
    ],
    images: [],
  };
}
