/**
 * Technical data limits (D18) and the dimensions of grids (D2). The rationale
 * of each value is in docs/DATA_MODEL.md#limits. There is no limit on the
 * number of grids: only the size of the whole document is bounded.
 *
 * Pure values: no React, React Native or native imports.
 *
 * @format
 */

/** Rows and columns are each configured from 1 to 6 (D2). */
export const MIN_GRID_DIMENSION = 1;
export const MAX_GRID_DIMENSION = 6;

/** Dimensions offered for a new grid (PO M2A). */
export const DEFAULT_NEW_GRID_ROWS = 2;
export const DEFAULT_NEW_GRID_COLUMNS = 3;

/** Longest grid name, in Unicode code points. */
export const MAX_GRID_NAME_LENGTH = 100;

/**
 * Longest card label, in Unicode code points. Spoken at the default rate it
 * stays far below the 120-second speech ceiling of D6.
 */
export const MAX_CARD_LABEL_LENGTH = 500;

/** Largest document, in bytes of its UTF-8 serialization. */
export const MAX_DOCUMENT_BYTES = 16 * 1024 * 1024;
